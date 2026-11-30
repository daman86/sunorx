"""Fictional-only in-memory reference. Trusted server adapter, not public API.
No real authentication, persistence, clinical safety classifier or model calls.
All methods accepting trusted decisions must be called by server code, never LLM/client.
"""
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
import json, math
from jsonschema import Draft202012Validator, FormatChecker

HERE=Path(__file__).parent
ACTIONS=['routine_intake','manual_review','prompt_clinician_review','immediate_in_person_review','emergency']
LANG={'en','hi','hinglish'}
PURPOSE={'record':'intake_record','read_history':'history_access','share_summary':'summary_share','sensitive_intake':'sensitive_intake','partner_intake':'partner_intake'}
ADMIN_FIELDS={'respondent','caregiver_relationship','caregiver_name','caregiver_authority','child_consent','child_present','child_can_answer','child_private_concern','sensitive_consent','partner_consent'}

def now(): return datetime.now(timezone.utc).isoformat()
def uid(prefix): return prefix+'-'+uuid4().hex

def dt(s):
    t=datetime.fromisoformat(s.replace('Z','+00:00'))
    if t.tzinfo is None: raise ValueError('timezone required')
    return t

def load(p): return json.loads(Path(p).read_text(encoding='utf-8'))
def schema(name): return load(HERE/(name+'.json'))
def check(schema,data): Draft202012Validator(schema,format_checker=FormatChecker()).validate(data)

def numeric(v): return isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v)

def validate_value(f,q):
    v,u=f['value'],f['unit']; t=q['answer_type']
    if f['status'] in {'unclear','declined'} or f['certainty']=='uncertain': return
    enums={'yes_no_unknown':{'yes','no','unknown'},'F_or_C':{'F','C'},'first_followup_unknown':{'first','followup','unknown'},'improved_worse_same_unknown':{'improved','worse','same','unknown'},'mild_moderate_severe_unknown':{'mild','moderate','severe','unknown'},'dry_productive_unknown':{'dry','productive','unknown'}}
    if t in enums:
        if not isinstance(v,str) or v not in enums[t]: raise ValueError('unrecognized enum; trusted normalization required')
        if t=='yes_no_unknown' and ((v=='yes' and f['polarity']!='positive') or (v=='no' and f['polarity']!='negative') or v=='unknown'): raise ValueError('yes/no polarity or unknown requires clarification')
    elif t=='age_value_unit':
        if not numeric(v) or v<0 or u not in {'days','months','years'}: raise ValueError('age with explicit unit required')
    elif t=='age_years':
        if not numeric(v) or v<0 or u!='years': raise ValueError('age years required')
    elif t=='number':
        if not numeric(v): raise ValueError('number required')
    elif t=='integer_0_10':
        if type(v)!=int or not 0<=v<=10: raise ValueError('integer 0–10 required')
    elif t=='measurement':
        # Do not convert units or infer BP components. Structured BP etc require Phase 5 adapter.
        if not numeric(v) or not u: raise ValueError('measurement value/unit required; complex measurement needs adapter')
    elif t=='text':
        if not isinstance(v,str) or not v.strip(): raise ValueError('nonempty text required')
    else: raise ValueError('unsupported answer type')

class Memory:
    def __init__(self, phase2, phase3, directory):
        self.q={q['id']:q for q in load(Path(phase2)/'knowledge_bank.json')['questions']}
        self.rules={r['id'] for r in load(Path(phase2)/'intelligence_rules.json')['rules']}
        self.routes={r['module']:r['specialty'] for r in load(Path(phase2)/'routing.json')['routes']}
        self.response_schema=load(Path(phase3)/'response_schema.json')
        self.summary_fields={r['field'] for r in load(Path(phase2)/'summary_schema.json')['fields']}
        check(schema('identity_schema'),directory)
        self.directory=deepcopy(directory);self.sessions={};self.audit=[]
        for name,key in [('accounts','user_id'),('patients','patient_id'),('access_grants','grant_id'),('consents','consent_id'),('speaker_profiles','speaker_profile_id')]:
            records=self.directory[name]
            if len({r[key] for r in records})!=len(records): raise ValueError('duplicate directory IDs')
        for g in self.directory['access_grants']:
            self._find('accounts','user_id',g['user_id']);self._find('patients','patient_id',g['patient_id'])
            c=self._find('consents','consent_id',g['consent_ref'])
            if (c['user_id'],c['patient_id'],c['purpose'])!=(g['user_id'],g['patient_id'],'intake_record'): raise ValueError('invalid grant consent binding')
    def _find(self,table,key,value):
        for item in self.directory[table]:
            if item[key]==value: return item
        raise PermissionError('unavailable or unauthorized')
    def _actor(self,ctx):
        # Context is supplied ONLY by trusted authenticated server middleware; not an auth implementation.
        if not ctx.get('authenticated') or not ctx.get('speaker_confirmed') or not ctx.get('private_context') or dt(ctx['expires_at'])<=datetime.now(timezone.utc): raise PermissionError('verified private session required')
        u=self._find('accounts','user_id',ctx['user_id'])
        if u['status']!='active': raise PermissionError('account unavailable')
        return u['user_id']
    def _consent(self,user,patient,purpose,consent_id=None):
        for c in self.directory['consents']:
            if (c['user_id'],c['patient_id'],c['purpose'])==(user,patient,purpose) and (consent_id is None or c['consent_id']==consent_id) and c['status']=='active' and (c['expires_at'] is None or dt(c['expires_at'])>datetime.now(timezone.utc)) and dt(c['timestamp'])<=datetime.now(timezone.utc): return c
        raise PermissionError('permission unavailable')
    def _grant(self,ctx,patient,op,grant_id=None):
        user=self._actor(ctx); p=self._find('patients','patient_id',patient)
        # Unknown age is not treated as adult. Fixture age is verified by provisioning adapter, not inferred.
        age=p['age_value']; unit=p['age_unit']; child=age is not None and unit is not None and (unit=='years' and age<18 or unit=='months' and age<216 or unit=='days' and age<6575)
        for g in self.directory['access_grants']:
            if g['user_id']!=user or g['patient_id']!=patient or (grant_id is not None and g['grant_id']!=grant_id) or g['status']!='active' or op not in g['permissions'] or not dt(g['issued_at'])<=datetime.now(timezone.utc)<dt(g['expires_at']): continue
            if age is None or unit is None: continue
            if child and g['authority_basis'] not in {'authorized_caregiver','clinician_managed'}: continue
            if g['relationship']!='self' and g['authority_basis']=='self': continue
            try:
                self._consent(user,patient,'intake_record',g['consent_ref']);self._consent(user,patient,PURPOSE[op]);return g
            except PermissionError: continue
        raise PermissionError('permission unavailable')
    def _audit(self,op,user,patient,encounter=None):
        self.audit.append({'operation':op,'user_id':user,'patient_id':patient,'encounter_id':encounter,'timestamp':now()})
    def profiles(self,ctx):
        user=self._actor(ctx); result=[]
        for p in self.directory['patients']:
            try: g=self._grant(ctx,p['patient_id'],'record')
            except PermissionError: continue
            result.append({'patient_id':p['patient_id'],'display_label':p['display_label'],'relationship':g['relationship']})
        return result
    def greeting(self,ctx,simulated_match=False):
        try: user=self._actor(ctx)
        except (PermissionError,KeyError,ValueError): return {'kind':'neutral','display_name':None,'simulated':True}
        if simulated_match:
            try:
                u=self._find('accounts','user_id',user)
                if not u['adult_verified']: raise PermissionError()
                active=[p for p in self.directory['speaker_profiles'] if p['user_id']==user and p['status']=='active']
                if len(active)!=1: raise PermissionError()
                self._consent(user,None,'voice_personalization',active[0]['consent_id'])
            except PermissionError: return {'kind':'neutral','display_name':None,'simulated':True}
            return {'kind':'personalized','display_name':u['display_name'],'simulated':True}
        return {'kind':'neutral','display_name':None,'simulated':True}
    def open_encounter(self,ctx,patient,language,previous=None):
        if language not in LANG: raise ValueError('unsupported language')
        g=self._grant(ctx,patient,'record');user=g['user_id']
        if previous is not None:
            self._grant(ctx,patient,'read_history'); old=self.sessions.get(previous)
            if not old or old['patient_id']!=patient or old['status'] in {'active','paused'}: raise PermissionError('prior encounter unavailable')
        eid=uid('enc');t=now()
        s={'pack_version':'2.1','schema_version':'4.1','encounter_id':eid,'patient_id':patient,'respondent_user_id':user,'previous_encounter_id':previous,'permission_grant_id':g['grant_id'],'intake_consent_id':g['consent_ref'],'language':language,'status':'active','created_at':t,'updated_at':t,'revision':0,'turns':[],'instances':[],'evidence':[],'answers':[],'asked_questions':[],'clarifications':[],'route':{'specialty':None,'active_modules':[],'rationale_evidence_ids':[],'history':[]},'safety':{'action':'routine_intake','status':'not_assessed','rule_ids':[],'unresolved_critical':True,'history':[]},'corrections':[],'verification':{'confirmation_offered':False,'patient_confirmed':False,'delivery_status':'not_sent'}}
        check(schema('session_schema'),s);self.sessions[eid]=s; self._audit('open',user,patient,eid);return eid
    def _session(self,ctx,eid,op='record',active=False):
        s=self.sessions.get(eid)
        if not s: raise PermissionError('encounter unavailable')
        self._grant(ctx,s['patient_id'],op,s['permission_grant_id'] if op=='record' else None)
        if op=='record' and s['respondent_user_id']!=self._actor(ctx): raise PermissionError('respondent mismatch')
        if active and s['status']!='active': raise PermissionError('encounter not active')
        return s
    def _save(self,old,new):
        new['revision']=old['revision']+1;new['updated_at']=now();check(schema('session_schema'),new);self.sessions[new['encounter_id']]=new
        return deepcopy(new)
    def _sensitive_read_gate(self,ctx,s):
        if any(self.q[e['question_id']]['module'].startswith(('GYN_','IVF_')) for e in s['evidence']):
            self._grant(ctx,s['patient_id'],'sensitive_intake')
    def read(self,ctx,eid):
        s=self._session(ctx,eid);self._sensitive_read_gate(ctx,s);self._audit('read_current',self._actor(ctx),s['patient_id'],eid);return deepcopy(s)
    def previous_history(self,ctx,eid):
        s=self._session(ctx,eid);self._grant(ctx,s['patient_id'],'read_history');prev=s['previous_encounter_id']
        if not prev:return None
        old=self.sessions.get(prev)
        if not old or old['patient_id']!=s['patient_id']: raise PermissionError('prior encounter unavailable')
        self._sensitive_read_gate(ctx,old)
        # Return only to trusted server. Do not automatically send raw history to model.
        self._audit('read_history',self._actor(ctx),s['patient_id'],prev)
        return {'encounter_id':prev,'patient_id':s['patient_id'],'evidence':deepcopy(old['evidence']),'historical_only':True}
    def record_turn(self,ctx,eid,transcript,language,*,trusted_precheck_action,rule_ids=()):
        s=self._session(ctx,eid,active=True)
        if not transcript.strip() or language not in LANG or trusted_precheck_action not in ACTIONS:raise ValueError('invalid turn')
        n=deepcopy(s);t={'turn_id':uid('turn'),'encounter_id':eid,'speaker_id':self._actor(ctx),'subject_id':s['patient_id'],'transcript':transcript,'language':language,'timestamp':now()};n['turns'].append(t)
        n['safety']['status']='pending';n['safety']['unresolved_critical']=True
        self._raise_safety(n,trusted_precheck_action,rule_ids,'trusted precheck; Phase 5 must implement classifier')
        self._save(s,n);return deepcopy(t)
    def _raise_safety(self,s,action,rule_ids,reason):
        if action not in ACTIONS or not set(rule_ids)<=self.rules:raise ValueError('unknown safety decision/rule')
        if ACTIONS.index(action)>ACTIONS.index(s['safety']['action']): s['safety']['action']=action
        if action!='routine_intake':
            s['safety']['rule_ids']=sorted(set(s['safety']['rule_ids'])|set(rule_ids));s['safety']['status']='escalated';s['safety']['unresolved_critical']=True
            s['status']={'emergency':'emergency','immediate_in_person_review':'immediate_review','prompt_clinician_review':'prompt_review','manual_review':'incomplete_handover'}[s['safety']['action']]
        s['safety']['history'].append({'action':action,'rule_ids':list(rule_ids),'timestamp':now(),'reason':reason})
    def set_safety(self,ctx,eid,action,rule_ids,*,unresolved_critical):
        s=self._session(ctx,eid);n=deepcopy(s);self._raise_safety(n,action,rule_ids,'trusted post-validation safety decision')
        if n['safety']['action']=='routine_intake':n['safety']['status']='assessed';n['safety']['unresolved_critical']=bool(unresolved_critical)
        return self._save(s,n)
    def pause(self,ctx,eid):
        s=self._session(ctx,eid);n=deepcopy(s)
        if n['status']=='active':n['status']='paused'
        return self._save(s,n)
    def switch_language(self,ctx,eid,language):
        s=self._session(ctx,eid,active=True)
        if language not in LANG:raise ValueError('language')
        n=deepcopy(s);n['language']=language;return self._save(s,n)
    def apply_extract(self,ctx,eid,proposal,*,approved_indices=(),instance_bindings=None,confirmed_corrections=None):
        """Trusted reviewer/validator supplies indices and bindings, never from the model alone.
        No semantic approval is automated here. Reject questionable data; keep transcript for review.
        Corrections map candidate index -> old evidence ID, explicitly confirmed by trusted adapter.
        """
        s=self._session(ctx,eid,active=True);check(self.response_schema,proposal)
        if proposal['mode']!='EXTRACT' or not s['turns'] or proposal['turn_id']!=s['turns'][-1]['turn_id']:raise ValueError('mode/turn mismatch')
        if proposal['question_proposal'] is not None or proposal['summary_items']:raise ValueError('mode mismatch')
        if proposal['subject_or_speaker_change'] or proposal['administrative_gate'] is not None or proposal['status']!='ok' or proposal['review_reasons']:
            return self.pause(ctx,eid)
        if proposal['safety_observations']:
            # Do not interpret observations here; stop routine processing until Phase 5 validates.
            n=deepcopy(s);self._raise_safety(n,'manual_review',[],'unvalidated model safety observation: independent safety decision required');return self._save(s,n)
        if proposal['unmapped_evidence']:
            return self.pause(ctx,eid)
        n=deepcopy(s);turn=n['turns'][-1];bindings=instance_bindings or {};cor=confirmed_corrections or {}
        # Prevent duplicate replay of a processed turn; candidates in same batch remain possible.
        if any(e['turn_id']==turn['turn_id'] for e in n['evidence']):raise ValueError('turn already merged')
        approvals=set(approved_indices)
        if any(type(i)!=int or i<0 or i>=len(proposal['facts']) for i in approvals):raise ValueError('invalid approval')
        local_ids={}
        for i,f in enumerate(proposal['facts']):
            if i not in approvals:continue
            q=self.q.get(f['question_id']);ev=f['evidence']
            if not f['persistence_candidate'] or not q or q['field']!=f['field'] or q['field_scope']!=f['scope']:raise ValueError('candidate not eligible')
            if ev['turn_id']!=turn['turn_id'] or ev['speaker_id']!=turn['speaker_id'] or ev['subject_id']!=s['patient_id'] or not ev['quote'].strip() or ev['quote'] not in turn['transcript']:raise ValueError('evidence/subject mismatch')
            if f['field'] in ADMIN_FIELDS or f['field'].startswith('partner_'):raise ValueError('administrative/partner data requires separate trusted workflow')
            if q['module'].startswith(('GYN_','IVF_')):self._grant(ctx,s['patient_id'],'sensitive_intake')
            if f['temporality']=='hypothetical':raise ValueError('hypothetical fact cannot be stored as clinical answer')
            validate_value(f,q)
            scope=f['scope'];sid=f['scope_id'];local=f['proposed_local_instance']
            if scope=='case':
                if sid is not None or local is not None:raise ValueError('case has no instance ID')
            elif sid is not None:
                if local is not None or not any(x['scope_id']==sid and x['kind']==scope for x in n['instances']):raise ValueError('unknown scope instance')
            else:
                if not local or local not in bindings:raise ValueError('trusted scope binding required')
                b=bindings[local]
                if b['kind']!=scope or not b['label'].strip():raise ValueError('invalid scope binding')
                if local not in local_ids:
                    local_ids[local]=uid(scope);n['instances'].append({'scope_id':local_ids[local],'kind':scope,'label':b['label'],'subject_id':s['patient_id'],'encounter_id':eid,'created_at':now()})
                sid=local_ids[local]
                if not any(x['scope_id']==sid and x['kind']==scope for x in n['instances']):raise ValueError('local instance scope collision')
            key=next((a for a in n['answers'] if (a['field'],a['scope'],a['scope_id'],a['subject_id'])==(f['field'],scope,sid,s['patient_id'])),None)
            old_id=cor.get(i)
            if f['status']=='correction_proposed' and not old_id:raise ValueError('correction confirmation required')
            if old_id:
                if not key or old_id not in key['evidence_ids'] or not any(c['prior_evidence_id']==old_id and c['field']==f['field'] and c['evidence']==ev for c in proposal['correction_proposals']):raise ValueError('invalid correction reference')
                if any(c['old_evidence_id']==old_id for c in n['corrections']):raise ValueError('correction target already superseded')
            evidence_id=uid('ev');review='declined' if f['status']=='declined' else 'needs_clarification' if f['status']=='unclear' or f['certainty']=='uncertain' or f['polarity']=='uncertain' else 'validated'
            record={'evidence_id':evidence_id,'encounter_id':eid,'turn_id':turn['turn_id'],'question_id':q['id'],'field':f['field'],'scope':scope,'scope_id':sid,'subject_id':s['patient_id'],'speaker_id':turn['speaker_id'],'quote':ev['quote'],'value':deepcopy(f['value']),'unit':f['unit'],'time':f['time'],'polarity':f['polarity'],'temporality':f['temporality'],'certainty':f['certainty'],'status':f['status'],'timestamp':now(),'review_status':review,'supersedes':old_id}
            check(schema('evidence_schema'),record);n['evidence'].append(record)
            if key is None:
                key={'field':f['field'],'scope':scope,'scope_id':sid,'subject_id':s['patient_id'],'evidence_ids':[],'status':'unclear'};n['answers'].append(key)
            key['evidence_ids'].append(evidence_id)
            if old_id:n['corrections'].append({'old_evidence_id':old_id,'new_evidence_id':evidence_id,'timestamp':now()})
            superseded={c['old_evidence_id'] for c in n['corrections']}
            current=[e for e in n['evidence'] if e['evidence_id'] in key['evidence_ids'] and e['evidence_id'] not in superseded and e['temporality'] in {'current','not_applicable'}]
            vals={json.dumps([e['value'],e['unit'],e['polarity']],sort_keys=True,ensure_ascii=False) for e in current if e['review_status']=='validated'}
            key['status']='conflict' if len(vals)>1 else 'confirmed' if len(vals)==1 and all(e['review_status']=='validated' for e in current) else 'declined' if current and all(e['review_status']=='declined' for e in current) else 'unclear'
        n['safety']['unresolved_critical']=True;n['safety']['status']='pending'
        return self._save(s,n)
    def revoke_consent(self,consent_id):
        # Trusted provisioning/admin only. Caller must verify authorization separately.
        c=self._find('consents','consent_id',consent_id);c['status']='revoked'
        if c['purpose']=='voice_personalization':
            for p in self.directory['speaker_profiles']:
                if p['consent_id']==consent_id:p['status']='revoked';p['protected_template_ref']=None
    def revoke_grant(self,grant_id): self._find('access_grants','grant_id',grant_id)['status']='revoked'
    def summary_evidence(self,ctx,eid):
        # Internal evidence bundle, not a generated doctor-facing summary or delivery action.
        s=self._session(ctx,eid);self._grant(ctx,s['patient_id'],'share_summary');self._sensitive_read_gate(ctx,s);self._audit('summary_access',self._actor(ctx),s['patient_id'],eid)
        return {'case_id':eid,'patient_id':s['patient_id'],'evidence':deepcopy(s['evidence']),'corrections':deepcopy(s['corrections']),'safety_flags':deepcopy(s['safety']),'clinical_assessment':None,'delivery_status':'not_sent'}

    def set_route(self,ctx,eid,specialty,modules,evidence_ids):
        # Phase 5 must approve compatibility and guards; this only checks catalog membership and provenance.
        s=self._session(ctx,eid,active=True);n=deepcopy(s)
        if specialty not in set(self.routes.values()) or not modules or not set(modules)<=set(self.routes):raise ValueError('unknown route')
        if not evidence_ids or not set(evidence_ids)<={e['evidence_id'] for e in n['evidence'] if e['review_status']=='validated'}:raise ValueError('route evidence missing')
        n['route'].update(specialty=specialty,active_modules=list(dict.fromkeys(modules)),rationale_evidence_ids=list(evidence_ids));n['route']['history'].append({'specialty':specialty,'active_modules':n['route']['active_modules'],'evidence_ids':list(evidence_ids),'timestamp':now()})
        return self._save(s,n)
    def log_question(self,ctx,eid,qid,scope_id,*,eligible_pairs):
        # eligible_pairs must come from trusted Phase 5 evaluator, not model or client.
        s=self._session(ctx,eid,active=True);n=deepcopy(s)
        if n['safety']['action']!='routine_intake' or n['safety']['status']!='assessed' or n['safety']['unresolved_critical']:raise PermissionError('safety review pending')
        q=self.q.get(qid)
        if not q or (qid,scope_id) not in eligible_pairs:raise ValueError('ineligible question')
        if (q['field_scope']=='case' and scope_id is not None) or (q['field_scope']!='case' and not any(x['scope_id']==scope_id and x['kind']==q['field_scope'] for x in n['instances'])):raise ValueError('scope mismatch')
        if q['module'].startswith(('GYN_','IVF_')):self._grant(ctx,s['patient_id'],'sensitive_intake')
        if q['field'].startswith('partner_') or q['field'] in ADMIN_FIELDS:raise ValueError('separate workflow required')
        n['asked_questions'].append({'question_id':qid,'scope_id':scope_id,'turn_id':n['turns'][-1]['turn_id'] if n['turns'] else None,'timestamp':now()});return self._save(s,n)
    def log_clarification(self,ctx,eid,field,scope_id):
        s=self._session(ctx,eid,active=True);n=deepcopy(s)
        if not any(q['field']==field and ((q['field_scope']=='case' and scope_id is None) or any(x['scope_id']==scope_id and x['kind']==q['field_scope'] for x in n['instances'])) for q in self.q.values()):raise ValueError('unknown field/scope')
        if any(x['field']==field and x['scope_id']==scope_id for x in n['clarifications']):raise ValueError('clarification exhausted; clinician review if critical')
        n['clarifications'].append({'field':field,'scope_id':scope_id,'count':1});return self._save(s,n)
