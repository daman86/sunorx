"""Phase 5 fictional reference. Not a clinical classifier or public endpoint.
All trusted review arguments are SERVER-ONLY. No live patients. Unknowns fail closed.
"""
from dataclasses import dataclass, field
from pathlib import Path
from copy import deepcopy
import re, unicodedata
from memory import Memory, ACTIONS, ADMIN_FIELDS, validate_value, check, load, LANG
from consultation_review import ConsultationReview, digest

ROOT=Path(__file__).resolve().parent
OPS={'missing_or_unclear','module_active','symptom_for_module','relevant','for_each','equals','present','multiple_symptoms','summary_ready'}
# Eight clinical groups; IVF is a linked Gynaecology wing.
BASE={'Orthopaedics':['ORTHO_CORE'],'Gynaecology':['GYN_CORE'],'Paediatrics':['PED_PROFILE','PED_CORE','PED_SAFETY'],'Gastroenterology':['GI_CORE'],'Cardiology':['CARD_CORE','CARD_SAFETY']}
PED_MAP={'GP_FEVER':'PED_FEVER','GP_COUGH':'PED_RESP','GP_COLD':'PED_RESP','GP_THROAT':'PED_EAR_THROAT','ENT_EAR':'PED_EAR_THROAT','ENT_THROAT':'PED_EAR_THROAT','GI_VOMIT':'PED_GI','GI_DIARRHOEA':'PED_GI','GI_PAIN':'PED_GI','GI_CONSTIP':'PED_GI','DERM_CORE':'PED_SKIN','DERM_ALLERGY':'PED_SKIN','DERM_DRY':'PED_SKIN','GYN_URINARY':'PED_URINARY'}
# Exact additional labels for the frozen source's synthetic examples. No fuzzy inference.
EXTRA={'ankle injury':'ORTHO_ANKLE','twisted ankle':'ORTHO_ANKLE','hurt my ankle':'ORTHO_ANKLE','ear pain':'ENT_EAR','irregular cycles':'GYN_PERIOD','periods':'GYN_PERIOD','diarrhoea':'GI_DIARRHOEA','diarrhea':'GI_DIARRHOEA','hair fall':'DERM_HAIR','dandruff':'DERM_SCALP','palpitations':'CARD_PALP','cardiac follow up':'CARD_FOLLOWUP','fever and cough':None}
NEG={'no','none','no symptoms','not present','नहीं','नही','nahi','nahin','nope'}
YES={'yes','हाँ','हां','haan','han','ha'}
# Narrow high-risk sentinels, not exhaustive clinical triage. Ambiguous/history/negation -> human review.
SENTINELS=[('emergency','R88',r'\b(?:chest (?:pain|pressure|heaviness|tightness)|cannot breathe|can.t breathe|struggling to breathe|unresponsive|hasn.t woken up|face is drooping|sudden facial drooping|sudden weakness|new confusion|seizure|convulsions|heavy bleeding|collapsed|fainted during exercise)\b|सीने में (?:दर्द|दबाव)|साँस नहीं|सांस नहीं|seene mein (?:dard|pressure|dabav)|saans nahi|behosh|दौरा'),('emergency','R76',r'\b(?:vomit(?:ed|ing)? blood|coffee grounds|black tarry stool|black sticky stool|cannot pass stool or gas|cannot swallow (?:my |own )?saliva|sudden severe abdominal pain|green vomit)\b|उल्टी में खून|बहुत तेज़ पेट दर्द'),('emergency','R82',r'\b(?:swollen tongue|tongue suddenly swelled|lips and tongue suddenly swelled|skin peeling|painful widespread blisters|cannot swallow saliva)\b|त्वचा उतर रही|muh mein painful sores'),('emergency','R57',r'\b(?:button battery|multiple magnets|cannot feed|cannot suck|blue lips|chest indrawing|dark green vomit)\b'),('immediate_in_person_review','R76',r'\b(?:yellow eyes|bloody diarrhoea|bloody diarrhea|unable to keep fluids down|very little urine)\b|पीलिया'),('immediate_in_person_review','R82',r'\b(?:rapidly spreading painful|painful blisters around my eye)\b'),('immediate_in_person_review','R89',r'\b(?:newly swollen and painful|fainted yesterday|chest pressure .*gone now)\b')]
HIST=re.compile(r'\b(?:last year|years? ago|previously|histor(?:y|ical)|used to|if i|what if|had .* ago)\b',re.I)
def norm(v):return ' '.join(unicodedata.normalize('NFKC',str(v)).casefold().strip(' .?!,').split())
def stronger(a,b):return max((a,b),key=ACTIONS.index)
def decision(action,rule,reason):return {'action':action,'rules':[rule] if rule else [],'reason':reason}
# R28/R29 canonical source templates; pending clinical/bilingual review.
HANDOVER={
'emergency':{'en':'Please seek emergency medical help now. In India, call 112 or go to the nearest emergency department.','hi':'कृपया अभी आपातकालीन चिकित्सा सहायता लें। भारत में 112 पर कॉल करें या नज़दीकी अस्पताल के इमरजेंसी विभाग जाएँ।','hinglish':'Please abhi emergency medical help lein. India mein 112 par call karein ya nearest hospital ke emergency department mein jaayein.'},
'immediate_in_person_review':{'en':'Please seek urgent in-person medical care now.','hi':'कृपया अभी डॉक्टर से आमने-सामने तत्काल चिकित्सा सहायता लें।','hinglish':'Please abhi urgent in-person medical care lein.'},
'prompt_clinician_review':{'en':'Please arrange a prompt in-person clinician assessment.','hi':'कृपया जल्द से जल्द डॉक्टर से मिलकर जाँच कराएँ।','hinglish':'Please jaldi doctor se milkar assessment karayein.'}}

def precheck(text):
    """Independent finite sentinel pass; never asserts clinical safety. No persistence."""
    hit=decision('routine_intake',None,'No configured sentinel matched; independent clinical screen still required')
    for action,rule,pattern in SENTINELS:
        for m in re.finditer(pattern,text,re.I):
            # Do not classify a negated or historical mention as confirmed present. Still review it.
            prefix=text[max(0,m.start()-35):m.start()]
            clause=re.split(r'[.;!\n]|\bbut\b|\bhowever\b',text[:m.start()],flags=re.I)[-1]+text[m.start():].split('.')[0].split(';')[0]
            if re.search(r'\b(?:no|not|never|denies|without)\s+(?:\w+\s+){0,3}$',prefix,re.I) or HIST.search(clause) or re.search(r'\b(?:gone now|resolved|not now)\b',clause,re.I):
                # Recent resolved chest symptoms must still receive urgent assessment.
                a='immediate_in_person_review' if rule=='R88' and re.search(r'\b(?:today|this morning|yesterday|gone now|resolved)\b',text,re.I) else 'manual_review'
            else:a=action
            if ACTIONS.index(a)>ACTIONS.index(hit['action']):hit=decision(a,rule,'Configured sentinel matched; human review if context uncertain')
    return hit

def age_months(value,unit):
    if type(value) not in (int,float) or value<0:return None
    return value*12 if unit=='years' else value if unit=='months' else value/30.4375 if unit=='days' else None

@dataclass
class TrustedReview:
    """Server-side fixture/reviewer verdict, NOT model/client payload.
    A qualified external review of meaning, acute safety, subject and scope is REQUIRED.
    The engine checks shape, provenance and authorization; it cannot establish semantic truth.
    """
    approved_indices: tuple=()
    instance_bindings: dict=field(default_factory=dict)
    confirmed_corrections: dict=field(default_factory=dict)
    safety_action: str='manual_review'
    safety_rule_ids: tuple=()
    # Explicit reviewed applicability: name -> {value: bool, evidence_ids: [current IDs]}.
    relevance: dict=field(default_factory=dict)
    reviewed_audience: bool=False
    approved_summary_digest: str|None=None
    # Child administrative gate completed in trusted application, not inferred from voice.
    child_gate_confirmed: bool=False

class DecisionEngine:
    def __init__(self,memory,review=None,root=ROOT):
        self.m=memory;self.review=review or ConsultationReview(memory);self.root=Path(root)
        self.rows=load(self.root/'source/phase2/routing.json')['routes'];self.by_module={r['module']:r for r in self.rows}
        self.phrases={}
        for r in self.rows:
            for p in r['example_phrases'].split(';'):
                self.phrases.setdefault(norm(p),set()).add(r['module'])
        for p,mod in EXTRA.items():
            if mod:self.phrases.setdefault(norm(p),set()).add(mod)
        self.flags={};self.screened={};self.pending={};self.last_question={};self.role_verified={}
        for q in self.m.q.values():
            if set(q['ask_condition'])!={'all'} or any(len(p)!=1 or not set(p)<=OPS for p in q['ask_condition']['all']):raise ValueError('unsupported predicate in frozen source: '+q['id'])
    @classmethod
    def fictional(cls,root=ROOT):
        root=Path(root);return cls(Memory(root/'source/phase2',root/'source/phase3',load(root/'fictional_family.json')),root=root)
    def _out(self,action,**kw):return {'action':action,**kw,'clinical_clearance':False}
    def _handover(self,ctx,eid,action,rule_ids,reason):
        lang='en'
        try:
            state=self.m.set_safety(ctx,eid,action,rule_ids,unresolved_critical=True);action=state['safety']['action'];lang=state['language']
        except (PermissionError,ValueError,KeyError):pass
        return self._out(action,rule_ids=list(rule_ids),reason=reason,delivery_status='not_sent',message=HANDOVER.get(action,{}).get(lang))
    def receive(self,ctx,eid,text,language,*,trusted_review=None):
        # No identity gate before safety. Do not store unauthorised transcript.
        if not isinstance(text,str) or not text.strip():return self._out('manual_review',reason='missing transcript')
        hit=precheck(text)
        if isinstance(trusted_review,TrustedReview):
            if trusted_review.safety_action not in ACTIONS or not set(trusted_review.safety_rule_ids)<=self.m.rules:
                if hit['action']=='routine_intake':hit=decision('manual_review','R02','invalid independent safety review')
                trusted_review=TrustedReview()
            if ACTIONS.index(trusted_review.safety_action)>ACTIONS.index(hit['action']):hit={'action':trusted_review.safety_action,'rules':list(trusted_review.safety_rule_ids),'reason':'independent reviewed safety decision'}
        elif hit['action']=='routine_intake':hit=decision('manual_review','R02','Independent clinical safety review not available')
        # Escalation is sticky for an authorized existing encounter, including after
        # its routine intake has closed. Never leak stored status to an unknown caller.
        try:
            prior=self.m.read(ctx,eid)
        except (PermissionError,KeyError,ValueError):
            prior=None
        if prior and prior['safety']['action']!='routine_intake':
            action=stronger(prior['safety']['action'],hit['action'])
            rules=sorted(set(prior['safety']['rule_ids'])|set(hit['rules']))
            if action!=prior['safety']['action']:
                return self._handover(ctx,eid,action,rules,'New warning raises existing escalation')
            return self._out(action,rule_ids=rules,reason='Existing escalation remains active',delivery_status='not_sent',message=HANDOVER.get(action,{}).get(language,HANDOVER.get(action,{}).get('en')))
        if hit['action']!='routine_intake':
            # Escalate without requiring permission; if permitted store only via memory.
            try:self.m.record_turn(ctx,eid,text,language,trusted_precheck_action=hit['action'],rule_ids=hit['rules'])
            except (PermissionError,KeyError,ValueError):pass
            return self._out(hit['action'],rule_ids=hit['rules'],reason=hit['reason'],delivery_status='not_sent',message=HANDOVER.get(hit['action'],{}).get(language,HANDOVER.get(hit['action'],{}).get('en')))
        try:
            if eid in self.pending:return self._out('manual_review',reason='previous turn has not been validated')
            t=self.m.record_turn(ctx,eid,text,language,trusted_precheck_action='routine_intake')
            self.pending[eid]=t['turn_id'];self.screened.pop(eid,None);self.last_question.pop(eid,None)
            return self._out('extract',turn=t)
        except (PermissionError,KeyError,ValueError):return self._out('permission_required',reason='verified patient-specific consent required')
    def _active(self,s):
        old={c['old_evidence_id'] for c in s['corrections']}; confirmed={(a['field'],a['scope_id']) for a in s['answers'] if a['status']=='confirmed'}
        return [e for e in s['evidence'] if e['review_status']=='validated' and e['evidence_id'] not in old and e['temporality'] in {'current','not_applicable'} and (e['field'],e['scope_id']) in confirmed]
    def _values(self,s,f,sid=None):return [e for e in self._active(s) if e['field']==f and e['scope_id']==sid]
    def _value(self,s,f,sid=None):
        a=self._values(s,f,sid);return a[-1]['value'] if a else None
    def _status(self,s,f,sid=None):return next((a['status'] for a in s['answers'] if a['field']==f and a['scope_id']==sid),'missing')
    def _age(self,s):
        es=self._values(s,'age');p=self.m._find('patients','patient_id',s['patient_id']);provisioned=age_months(p['age_value'],p['age_unit'])
        if self._status(s,'age')=='conflict':return None
        if es:
            e=es[-1];a=age_months(e['value'],e['unit']);return None if a is None or provisioned is None or (a<216)!=(provisioned<216) else a
        return provisioned # fictional, trusted provisioning only; not an age estimator
    def _labels(self,s):
        # Current affirmative complaint and reviewed scope labels supported by current evidence.
        a=self._active(s);out=[]
        for e in a:
            if e['field'] in {'chief_complaint','associated_symptoms'} and e['polarity']=='positive' and isinstance(e['value'],str):
                for label in re.split(r'\s*(?:,|;|\band\b| और | aur )\s*',e['value'],flags=re.I):
                    if norm(label) not in NEG:out.append((norm(label),None,e['evidence_id']))
        for i in s['instances']:
            if i['kind']=='symptom':
                ev=[e for e in a if e['scope_id']==i['scope_id'] and e['polarity']=='positive']
                if ev:out.append((norm(i['label']),i['scope_id'],ev[0]['evidence_id']))
        return out
    def _route(self,s):
        age=self._age(s);labels=self._labels(s);mods=set();bind={};ids=[];unmatched=[]
        if age is None:return None,{},[],'unknown or conflicting age'
        child=age<216
        for label,sid,evid in labels:
            found=set(self.phrases.get(label,()))-{'MANUAL_REVIEW','PED_PROFILE','PED_CORE','PED_SAFETY'}
            if child:
                found={PED_MAP.get(m,m) for m in found if m.startswith('PED_') or m in PED_MAP}
            else:found={m for m in found if not m.startswith('PED_')}
            if not found:unmatched.append(label);continue
            # Overlapping exact aliases are not silently resolved.
            if len({self.m.routes[m] for m in found})>1:return None,{},[],'ambiguous cross-specialty label'
            if any(m.startswith('ORTHO_') for m in found) and ('injury' in label or 'twisted' in label or self._value(s,'injury_reported',sid)=='yes'):
                found.add('ORTHO_INJURY')
            mods|=found;ids.append(evid)
            if sid:
                for m in found:bind.setdefault(m,set()).add(sid)
        if unmatched:return None,{},[],'unsupported or unnormalized complaint: clinician review'
        if not mods:return None,{},[],None
        specs={self.m.routes[m] for m in mods}
        # Explicit compatible GP fever/cold/throat branches for ENT and associated fever.
        if len(specs)>1 and 'General Physician' in specs and len(specs)==2:
            other=next(x for x in specs if x!='General Physician'); gp={m for m in mods if m.startswith('GP_')}
            allowed={'GP_FEVER','GP_COLD','GP_THROAT'} if other=='ENT' else {'GP_FEVER'} if other=='Dermatology' else set()
            if gp<=allowed:specs={other}
        if len(specs)!=1:return None,{},[],'unresolved unrelated specialty branches'
        spec=next(iter(specs))
        if spec=='Gynaecology' and ('GYN_PREG' in mods or 'IVF_PARTNER' in mods):return None,{},[],'pregnancy or separately consenting partner requires clinician workflow'
        if child and 156<=age<216:return None,{},[],'adolescent confidential workflow not implemented'
        base=BASE.get(spec,[])
        if spec=='Dermatology' and mods-{'DERM_HAIR','DERM_SCALP','DERM_NAIL'}:base=['DERM_CORE','DERM_SAFETY']
        if spec=='Gynaecology' and any(m.startswith('IVF_') for m in mods):
            if mods & {'IVF_CYCLE','IVF_SAFETY'}:base=base+['IVF_SAFETY']
        if child and age<3:base=base+['PED_NEWBORN']
        if child and any(i['kind']=='medicine' for i in s['instances']):base=base+['PED_MED']
        for b in base:
            # Shared core binds the same symptom, never an unrelated one.
            bind[b]=set().union(*(bind.get(m,set()) for m in mods))
        if 'ORTHO_INJURY' in mods and not bind.get('ORTHO_INJURY'):bind['ORTHO_INJURY']=set().union(*(bind.get(m,set()) for m in mods))
        return (spec,sorted(mods|set(base))),bind,sorted(set(ids)),None
    def _fact_action(self,e,s):
        q=self.m.q[e['question_id']];a=q['action_rule'];v=e['value'];n=norm(v)
        if not a:return 'routine_intake'
        if a in ACTIONS:return a if e['polarity']=='positive' and n=='yes' else 'routine_intake' if e['polarity']=='negative' and n=='no' else 'manual_review'
        if a in {'manual_review_if_no','manual_review_if_no_or_unknown','manual_review_if_unknown'}:return 'manual_review' if n in NEG or n=='unknown' else 'routine_intake'
        if a=='route_pediatric_if_under_18_manual_if_unknown':return 'manual_review' if self._age(s) is None else 'routine_intake'
        if a=='prompt_review_if_no':return 'prompt_clinician_review' if n=='no' else 'routine_intake' if n=='yes' else 'manual_review'
        if a=='prompt_review_if_worsening_fever':
            inst=next((x for x in s['instances'] if x['scope_id']==e['scope_id']),None)
            return 'prompt_clinician_review' if n=='worse' and inst and 'GP_FEVER' in self.phrases.get(norm(inst['label']),set()) else 'routine_intake'
        if a in {'prompt_review_if_present','review_if_present','manual_review_if_present'}:
            if n in NEG or e['polarity']=='negative':return 'routine_intake'
            return 'manual_review' if a=='manual_review_if_present' else 'prompt_clinician_review'
        if a=='prompt_review_if_five_days_or_more':
            m=re.fullmatch(r'(\d+)\s+days?',n);return ('prompt_clinician_review' if int(m[1])>=5 else 'routine_intake') if m else 'manual_review'
        if a=='review_if_pale_stool':return 'immediate_in_person_review' if re.search(r'\b(?:pale|white|chalky)\b',n) else 'routine_intake' if n in {'normal','yellow','brown','green'} else 'manual_review'
        if a=='review_recent_chest_episode':return 'routine_intake' if e['polarity']=='negative' and n in NEG else 'immediate_in_person_review'
        if a=='review_faint_recovery':return 'emergency' if n in {'not recovered','unresponsive','no'} else 'immediate_in_person_review'
        if a=='evaluate_bp_reading':
            m=re.fullmatch(r'(\d{2,3})\s*/\s*(\d{2,3})\s*mmhg',n)
            if not m:return 'manual_review'
            hi,lo=map(int,m.groups());return 'immediate_in_person_review' if hi>=180 or lo>=120 else 'routine_intake' if hi>=90 and lo>=60 and hi>lo else 'manual_review'
        return 'manual_review'
    def _post_safety(self,s):
        action='routine_intake';rules=set()
        # Contradictory or unknown critical data never silently cleared. Inspect positives even in conflict.
        old={c['old_evidence_id'] for c in s['corrections']}
        for e in s['evidence']:
            if e['evidence_id'] in old or e['temporality'] not in {'current','not_applicable'}:continue
            q=self.m.q[e['question_id']]
            if e['review_status']!='validated':continue
            a=self._fact_action(e,s)
            if a!='routine_intake':action=stronger(action,a);rules.add('R08')
        age=self._age(s);mods={m for l,_,_ in self._labels(s) for m in self.phrases.get(l,set())}
        if age is not None and age<3 and mods&{'GP_FEVER','PED_FEVER'}:action=stronger(action,'immediate_in_person_review');rules.add('R58')
        if age is not None and age<6:
            temp=self._value(s,'temperature_value');unit=self._value(s,'temperature_unit')
            if type(temp) in (int,float) and unit in {'C','F'}:
                c=temp if unit=='C' else (temp-32)*5/9
                if (age<3 and (c>=38 or c<36)) or (3<=age<6 and c>=39):action=stronger(action,'immediate_in_person_review');rules.add('R58')
        if self._value(s,'pregnancy_possible')=='yes':action=stronger(action,'manual_review');rules.add('R46')
        return action,sorted(rules)
    def apply(self,ctx,eid,proposal,*,trusted_review):
        if not isinstance(trusted_review,TrustedReview):return self._handover(ctx,eid,'manual_review',['R10'],'reviewer unavailable')
        try:
            s=self.m.read(ctx,eid);check(self.m.response_schema,proposal)
            if s['safety']['action']!='routine_intake':return self._out(s['safety']['action'],reason='existing escalation')
            if self.pending.get(eid)!=proposal['turn_id'] or s['turns'][-1]['turn_id']!=proposal['turn_id']:raise ValueError('no matching screened turn')
            if trusted_review.safety_action not in ACTIONS or not set(trusted_review.safety_rule_ids)<=self.m.rules:raise ValueError('bad reviewer action')
            if trusted_review.safety_action!='routine_intake':return self._handover(ctx,eid,trusted_review.safety_action,trusted_review.safety_rule_ids,'reviewed post-extraction safety')
            if proposal['subject_or_speaker_change'] or proposal['administrative_gate'] or proposal['review_reasons'] or proposal['unmapped_evidence'] or proposal['status']!='ok':return self._handover(ctx,eid,'manual_review',['R66','R73'],'identity, extraction or ambiguity requires review')
            if proposal['safety_observations']:return self._handover(ctx,eid,'manual_review',['R02'],'model warning requires independently resolved safety assessment')
            # No silent rejection: unapproved persistence candidate means incomplete review.
            approved=set(trusted_review.approved_indices)
            if any(f['persistence_candidate'] and i not in approved for i,f in enumerate(proposal['facts'])):raise ValueError('unreviewed candidate')
            # Require reviewed binding to refer to the current quote, or exact named normalized label.
            for i in approved:
                f=proposal['facts'][i];q=self.m.q[f['question_id']];validate_value(f,q)
                if f['proposed_local_instance'] is not None:
                    b=trusted_review.instance_bindings[f['proposed_local_instance']]
                    if norm(b['label']) not in norm(f['evidence']['quote']):raise ValueError('scope label lacks literal quote support')
            # Check additional sensitive-intake authorization before committing
            # reviewed, normalized reproductive complaint labels through COMMON rows.
            # The already-consented raw transcript is not a validated clinical fact.
            sensitive_labels=[]
            for i in approved:
                f=proposal['facts'][i]
                if f['temporality'] in {'current','not_applicable'} and f['polarity']=='positive':
                    if f['field'] in {'chief_complaint','associated_symptoms'} and isinstance(f['value'],str):
                        sensitive_labels.extend(norm(x) for x in re.split(r'\s*(?:,|;|\band\b| और | aur )\s*',f['value'],flags=re.I))
                    if f['proposed_local_instance'] is not None:
                        sensitive_labels.append(norm(trusted_review.instance_bindings[f['proposed_local_instance']]['label']))
            if any(m.startswith(('GYN_','IVF_')) for label in sensitive_labels for m in self.phrases.get(label,set())):
                self.m._grant(ctx,s['patient_id'],'sensitive_intake')
            s=self.m.apply_extract(ctx,eid,proposal,approved_indices=trusted_review.approved_indices,instance_bindings=trusted_review.instance_bindings,confirmed_corrections=trusted_review.confirmed_corrections)
            self.pending.pop(eid,None)
            a,rs=self._post_safety(s)
            if a!='routine_intake':return self._handover(ctx,eid,a,rs,'frozen action token or age override')
            route,bind,ids,error=self._route(s)
            if error:return self._handover(ctx,eid,'manual_review',['R68'],error)
            if route:
                if route[0]=='Gynaecology':self.m._grant(ctx,s['patient_id'],'sensitive_intake')
                if route[0]=='Paediatrics':
                    if not trusted_review.child_gate_confirmed:return self._handover(ctx,eid,'manual_review',['R55'],'child administrative and consent gate requires trusted confirmation')
                    self.role_verified[eid]=True
                # Avoid adult proxy question wording and sensitive audience leakage in reference.
                g=self.m._grant(ctx,s['patient_id'],'record')
                if g['relationship']!='self' and route[0]!='Paediatrics':return self._handover(ctx,eid,'manual_review',['R66'],'adult proxy role-specific rendering deferred')
                if (s['route']['specialty'],s['route']['active_modules'])!=(route[0],route[1]):s=self.m.set_route(ctx,eid,*route,ids)
            self._set_flags(eid,s,trusted_review.relevance)
            s=self.m.set_safety(ctx,eid,'routine_intake',[],unresolved_critical=False)
            self.screened[eid]=s['revision']
            return self.next(ctx,eid)
        except (ValueError,PermissionError,KeyError,IndexError,TypeError,AttributeError) as e:return self._handover(ctx,eid,'manual_review',['R73'],type(e).__name__+': validation failed')
        except Exception:return self._handover(ctx,eid,'manual_review',['R73'],'schema or unexpected validation failure')
    def _set_flags(self,eid,s,flags):
        active={e['evidence_id'] for e in self._active(s)}; known={p['relevant'] for q in self.m.q.values() for p in q['ask_condition']['all'] if 'relevant' in p}
        for k,x in flags.items():
            name,sep,sid=k.partition('@')
            if name not in known or type(x.get('value')) is not bool or not x.get('evidence_ids') or not set(x['evidence_ids'])<=active:raise ValueError('unsupported relevance evidence')
            if sep and (not any(i['scope_id']==sid for i in s['instances']) or not any(e['scope_id']==sid and e['evidence_id'] in x['evidence_ids'] for e in self._active(s))):raise ValueError('scope relevance evidence missing')
        self.flags[eid]=deepcopy(flags)
    def _flag(self,s,k,sid=None):
        # Explicit reviewed context flag only; otherwise derive small set from confirmed fields.
        active={e['evidence_id'] for e in self._active(s)};x=self.flags.get(s['encounter_id'],{}).get(k+'@'+sid if sid else k)
        if sid and x is None and sum(i['kind']=='symptom' for i in s['instances'])<=1:x=self.flags.get(s['encounter_id'],{}).get(k)
        if x and set(x['evidence_ids'])<=active:return x['value']
        if k in {'joint_involved','limb_involved','lower_limb','upper_limb'}:
            if sid:
                label=next((i['label'] for i in s['instances'] if i['scope_id']==sid),'');mods=self.phrases.get(norm(label),set())
            else:mods=set(s['route']['active_modules'])
            regions=mods&{'ORTHO_ANKLE','ORTHO_KNEE','ORTHO_HIP','ORTHO_HAND','ORTHO_SHOULDER','ORTHO_JOINT'}
            if regions:
                if k in {'joint_involved','limb_involved'}:return True
                return True if regions & ({'ORTHO_ANKLE','ORTHO_KNEE','ORTHO_HIP'} if k=='lower_limb' else {'ORTHO_HAND','ORTHO_SHOULDER'}) else None
        if k=='temperature_not_measured':v=self._value(s,'temperature_measured');return None if v is None else v=='no'
        if k=='bp_reading_reported':return self._value(s,'bp_reading') is not None
        if k=='proxy_respondent':return self.m._find('access_grants','grant_id',s['permission_grant_id'])['relationship']!='self'
        if k in {'pregnancy_context','pregnancy_relevant','menstruation_relevant','sexual_history_relevant','reproductive_history_relevant','pregnancy_history_relevant','current_pregnancy','recent_pregnancy','current_or_possible_pregnancy','current_or_recent_pregnancy'}:return None
        if self._value(s,k,sid) is not None:return norm(self._value(s,k,sid)) not in NEG
        return None
    def _scope_pairs(self,q,s,bind):
        if q['field_scope']=='case':return [None]
        kind=q['field_scope'];return [i['scope_id'] for i in s['instances'] if i['kind']==kind and any(e['scope_id']==i['scope_id'] for e in self._active(s))]
    def _qstatus(self,q,s,sid):
        st=self._status(s,q['field'],sid)
        if st!='confirmed' or q['priority']!='P0':return st
        # Same field is not proof of equivalent warning wording.
        if any(e['question_id']==q['id'] or self.m.q[e['question_id']]['text']==q['text'] for e in self._values(s,q['field'],sid)):return 'confirmed'
        return 'missing'
    def _condition(self,q,s,sid,mods,bind):
        unknown=False
        for p in q['ask_condition']['all']:
            op,val=next(iter(p.items()))
            if op=='missing_or_unclear':r=self._qstatus(q,s,sid)!='confirmed'
            elif op=='module_active':r=val in mods
            elif op=='symptom_for_module':r=sid in bind.get(val,set())
            elif op=='relevant':r=self._flag(s,val,sid)
            elif op=='equals':
                v=self._value(s,val[0],sid);v=self._value(s,val[0]) if v is None else v;r=None if v is None else v==val[1]
            elif op=='present':
                ev=self._values(s,val,sid);ev=self._values(s,val) if not ev and sid is not None and self._status(s,val,sid)=='missing' else ev
                # A reviewed explicit not-applicable flag is evidence that the optional upstream measurement/context was not supplied; absence alone is unknown.
                r=(False if self._flag(s,val,sid) is False else None) if not ev else ev[-1]['polarity']=='positive' and norm(ev[-1]['value']) not in NEG
            elif op=='multiple_symptoms':r=len({i['scope_id'] for i in s['instances'] if i['kind']=='symptom'})>1
            elif op=='summary_ready':r=False # application review lifecycle, not LLM question
            elif op=='for_each':
                if val=='active_symptom':r=sid is not None
                elif val=='reported_complaint_medicine':r=sid is not None and any(i['scope_id']==sid and i['kind']=='medicine' for i in s['instances'])
                elif val=='active_ortho_symptom':r=any(sid in v for k,v in bind.items() if k.startswith('ORTHO_'))
                elif val=='active_ortho_injury':r=sid in bind.get('ORTHO_INJURY',set())
                else:r=None
            else:r=None
            if r is False:return False
            if r is None:unknown=True
        return None if unknown else True
    def evaluate(self,ctx,eid):
        s=self.m.read(ctx,eid);route,bind,ids,error=self._route(s);mods=set(route[1]) if route else set();eligible=[];blockers=[];deferred=[];done=set()
        if error:return {'eligible':[],'blockers':[error],'deferred':[],'sufficient':False}
        child=self._age(s) is not None and self._age(s)<216
        if not child and self.m._grant(ctx,s['patient_id'],'record')['relationship']!='self':return {'eligible':[],'blockers':['adult proxy role-specific rendering deferred'],'deferred':[],'sufficient':False}
        for q in self.m.q.values():
            if q['module']=='CONFIRM' or q['field'] in ADMIN_FIELDS or q['field'].startswith('partner_'):continue
            if q['specialty']=='COMMON':
                if child:continue
            elif q['module'] not in mods:continue
            # Current verified age and relationship are trusted fixture gates, not medical fact inference.
            if q['field']=='age' and self._age(s) is not None:continue
            if q['module'].startswith(('GYN_','IVF_')):
                try:self.m._grant(ctx,s['patient_id'],'sensitive_intake')
                except PermissionError:blockers.append('sensitive permission unavailable');continue
            pairs=self._scope_pairs(q,s,bind)
            if q['field_scope']!='case' and not pairs and (q['required']=='Yes' or q['priority']=='P0') and route and q['module'] in mods:
                blockers.append('unbound scope:'+q['id']);continue
            for sid in pairs:
                applicable=self._condition(q,s,sid,mods,bind)
                if applicable is False:continue
                key=(q['field'],sid);critical=q['priority']=='P0';required=q['required']=='Yes'
                if applicable is None:
                    # Conditional predicate with unanswered dependency can be resolved by its own eligible question.
                    if critical or required or q['required']=='Conditional':blockers.append('unresolved applicability:'+q['id'])
                    else:deferred.append('unknown relevance:'+q['id'])
                    continue
                st=self._qstatus(q,s,sid)
                if st=='confirmed':continue
                asked=sum(1 for a in s['asked_questions'] if a['scope_id']==sid and (a['question_id']==q['id'] or (q['priority']!='P0' and self.m.q[a['question_id']]['field']==q['field']) or self.m.q[a['question_id']]['text']==q['text']))
                if st=='declined' and not critical:continue
                if asked>=2 or (st=='declined' and critical):
                    if critical:blockers.append('critical unanswered:'+q['id'])
                    elif required and st not in {'unclear','declined'}:blockers.append('required response unresolved:'+q['id'])
                    else:deferred.append('document noncritical unknown:'+q['id'])
                    continue
                # Applicable conditional questions treated as relevant; optional questions never gate summary.
                rank=(0 if critical else 1 if required and q['module']=='PROFILE' else 2 if required and q['module']=='HPI' else 3 if required else 4 if q['required']=='Conditional' else 5,int(q['priority'][1]),q['order'],q['id'])
                eligible.append({'question_id':q['id'],'scope_id':sid,'field':q['field'],'rank':rank,'required':required or critical or q['required']=='Conditional','clarify':asked==1})
        eligible.sort(key=lambda x:x['rank']);dedup=[]
        for x in eligible:
            q=self.m.q[x['question_id']];k=(x['field'],x['scope_id'],tuple(q['text'].values()) if q['priority']=='P0' else None)
            if k not in done:dedup.append(x);done.add(k)
        # Explicit route and validated current complaint required; no clearance from empty bank.
        if not route:blockers.append('no confirmed route')
        if child and not self.role_verified.get(eid):blockers.append('child administrative gate not confirmed')
        if not self._values(s,'chief_complaint'):blockers.append('chief complaint missing')
        if route and not child and any(q['module']=='HPI' and q['required']=='Yes' and q['field_scope']=='symptom' for q in self.m.q.values()) and not any(i['kind']=='symptom' for i in s['instances']):blockers.append('reviewed symptom instance missing')
        sufficient=not blockers and not any(x['required'] for x in dedup) and s['safety']['action']=='routine_intake' and s['safety']['status']=='assessed' and not s['safety']['unresolved_critical']
        return {'eligible':dedup,'blockers':sorted(set(blockers)),'deferred':sorted(set(deferred)),'sufficient':sufficient}
    def next(self,ctx,eid):
        try:
            s=self.m.read(ctx,eid)
            if s['safety']['action']!='routine_intake':return self._out(s['safety']['action'],reason='existing escalation')
            if self.screened.get(eid)!=s['revision']:return self._handover(ctx,eid,'manual_review',['R73'],'state changed since independent safety assessment')
            d=self.evaluate(ctx,eid)
            if any(x.startswith('critical unanswered:') for x in d['blockers']):return self._handover(ctx,eid,'manual_review',['R06'],'critical response unresolved')
            if d['sufficient']:return self._out('summary_ready',deferred=d['deferred'])
            if eid in self.last_question:return deepcopy(self.last_question[eid])
            if not d['eligible']:return self._handover(ctx,eid,'manual_review',['R71'],'; '.join(d['blockers']) or 'no safe eligible question')
            p=d['eligible'][0];q=self.m.q[p['question_id']]
            if p['clarify']:self.m.log_clarification(ctx,eid,p['field'],p['scope_id'])
            s=self.m.log_question(ctx,eid,q['id'],p['scope_id'],eligible_pairs={(x['question_id'],x['scope_id']) for x in d['eligible']})
            self.screened[eid]=s['revision']
            text=q['text'][s['language']]
            if '{symptom}' in text:
                label=next(i['label'] for i in s['instances'] if i['scope_id']==p['scope_id']);text=text.replace('{symptom}',label)
            result=self._out('ask',question_id=q['id'],scope_id=p['scope_id'],text=text,language=s['language'],route=s['route'],pending_blockers=d['blockers'])
            self.last_question[eid]=deepcopy(result);return result
        except Exception:return self._handover(ctx,eid,'manual_review',['R73'],'no safe eligible action')
    def preview(self,ctx,eid,items,attachment_ids=(),*,trusted_review):
        # Only the same canonical reviewed payload is subsequently prepared; no delivery.
        s=self.m.read(ctx,eid)
        if self.screened.get(eid)!=s['revision'] or not self.evaluate(ctx,eid)['sufficient']:raise PermissionError('sufficiency and current safety required')
        if not isinstance(trusted_review,TrustedReview) or not trusted_review.reviewed_audience or trusted_review.approved_summary_digest!=digest({'encounter_id':eid,'revision':s['revision'],'items':items,'attachment_ids':list(attachment_ids)}):raise PermissionError('trusted semantic and audience review of exact preview required')
        return self.review.create_preview(ctx,eid,items,attachment_ids,trusted_semantic_approval=True,trusted_review_audience=True,trusted_sufficiency=True)
    def attach(self,ctx,eid,**metadata):return self.review.register_attachment(ctx,eid,**metadata)
    def remove_attachment(self,ctx,eid,aid):return self.review.remove_attachment(ctx,eid,aid)
    def correction(self,ctx,eid,token):return self.review.request_correction(ctx,eid,token)
    def confirm(self,ctx,eid,token,*,trusted_explicit_confirmation=False):return self.review.confirm(ctx,eid,token,trusted_explicit_confirmation=trusted_explicit_confirmation)
    def doctor_payload(self,ctx,eid,token,**trusted_share):return self.review.prepare_doctor_payload(ctx,eid,token,**trusted_share)
