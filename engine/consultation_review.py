"""Fictional-only Phase 4.2 extension. Trusted server adapter, not a public API.
No file bytes, malware scan, OCR, real auth, medical interpretation or delivery.
Place beside Phase 4 memory.py. Never expose trusted arguments to clients or LLM.
"""
from copy import deepcopy
import hashlib, json, re
from memory import now, uid

MIMES={'application/pdf','image/jpeg','image/png'}
INTERNAL={'conversation_audit','identity_access_audit','clinical_assessment'}

def canonical(data):
    return json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')

def digest(data): return hashlib.sha256(canonical(data)).hexdigest()

class ConsultationReview:
    def __init__(self,memory):
        self.m=memory; self.attachments={}; self.versions={}; self.reviews={}
    def _read(self,ctx,eid):
        # Phase 4's respondent-bound, private, verified, consented session.
        s=self.m.read(ctx,eid)
        return s
    def _list(self,eid): return self.attachments.get(eid,[])
    def _bump(self,eid): self.versions[eid]=self.versions.get(eid,0)+1
    def register_attachment(self,ctx,eid,*,blob_ref,mime,sha256,size_bytes,category,reported_date=None,scan_status='pending',trusted_upload_consent=False,trusted_subject_confirmed=False):
        s=self._read(ctx,eid)
        if s['status']!='active' or s['safety']['action']!='routine_intake':raise PermissionError('routine upload unavailable; prioritize handover')
        if not trusted_upload_consent or not trusted_subject_confirmed:raise PermissionError('upload permission and correct patient required')
        if mime not in MIMES or type(size_bytes)!=int or not 0<size_bytes<=10*1024*1024 or not re.fullmatch('[0-9a-f]{64}',sha256) or not isinstance(blob_ref,str) or not blob_ref.startswith('fixture:'):raise ValueError('invalid fictional file metadata')
        if category not in {'prescription','lab_report','imaging_report','discharge_summary','previous_consultation','other'} or scan_status not in {'pending','clean','rejected'}:raise ValueError('invalid metadata')
        a={'attachment_id':uid('att'),'patient_id':s['patient_id'],'encounter_id':eid,'uploaded_by':s['respondent_user_id'],'blob_ref':blob_ref,'mime_type':mime,'sha256':sha256,'size_bytes':size_bytes,'category':category,'reported_date':reported_date,'scan_status':scan_status,'source':'patient_uploaded_unverified','created_at':now(),'removed':False}
        self.attachments.setdefault(eid,[]).append(a);self._bump(eid);return deepcopy(a)
    def remove_attachment(self,ctx,eid,aid):
        self._read(ctx,eid)
        for a in self._list(eid):
            if a['attachment_id']==aid and not a['removed']:
                a['removed']=True;self._bump(eid);return
        raise PermissionError('attachment unavailable')
    def create_preview(self,ctx,eid,items,attachment_ids=(),*,trusted_semantic_approval=False,trusted_review_audience=False,trusted_sufficiency=False):
        s=self._read(ctx,eid)
        if not all((trusted_semantic_approval,trusted_review_audience,trusted_sufficiency)):raise PermissionError('trusted rendering, audience and sufficiency required')
        if s['status']!='active' or s['safety']['action']!='routine_intake' or s['safety']['status']!='assessed' or s['safety']['unresolved_critical']:raise PermissionError('routine preview cannot replace urgent/incomplete handover')
        if not isinstance(items,list) or not items:raise ValueError('summary items required')
        evidence={e['evidence_id']:e for e in s['evidence']}; superseded={c['old_evidence_id'] for c in s['corrections']}
        seen=set()
        for x in items:
            if not isinstance(x,dict) or set(x)!={'field','text_en','evidence_ids','status'} or x['field'] not in self.m.summary_fields-INTERNAL or x['field'] in seen or not isinstance(x['text_en'],str) or not x['text_en'].strip() or not isinstance(x['evidence_ids'],list) or x['status'] not in {'reported','unknown','unclear','declined','conflicting','app_verified_status'}:raise ValueError('invalid shared summary field')
            seen.add(x['field'])
            for e in x['evidence_ids']:
                if e not in evidence or e in superseded:raise ValueError('foreign or superseded evidence')
                if x['status']=='reported' and evidence[e]['review_status']!='validated':raise ValueError('reported fact lacks validation')
            if x['status']=='reported' and not x['evidence_ids']:raise ValueError('reported fact requires evidence')
        eligible={a['attachment_id']:a for a in self._list(eid) if not a['removed'] and a['scan_status']=='clean'}
        if len(set(attachment_ids))!=len(attachment_ids) or not set(attachment_ids)<=eligible.keys():raise ValueError('unavailable or unscanned attachment')
        attachments=[{k:eligible[i][k] for k in ('attachment_id','category','reported_date','sha256','source')} for i in attachment_ids]
        payload={'patient_id':s['patient_id'],'encounter_id':eid,'summary_version':uid('summary'),'source_revision':s['revision'],'attachment_revision':self.versions.get(eid,0),'items':deepcopy(items),'attachments':attachments,'clinical_assessment':None,'notice':'Patient-reported intake; uploaded documents not clinically verified.'}
        token=digest(payload); self.reviews[eid]={'payload':payload,'hash':token,'reviewer':s['respondent_user_id'],'state':'awaiting_confirmation'}
        return {'payload':deepcopy(payload),'sha256':token,'state':'awaiting_confirmation'}
    def _current(self,ctx,eid,token):
        s=self._read(ctx,eid);r=self.reviews.get(eid)
        if not r or r['hash']!=token or digest(r['payload'])!=token or r['payload']['source_revision']!=s['revision'] or r['payload']['attachment_revision']!=self.versions.get(eid,0) or r['reviewer']!=s['respondent_user_id']:raise PermissionError('preview stale or unavailable; regenerate')
        if s['status']!='active' or s['safety']['action']!='routine_intake' or s['safety']['unresolved_critical']:raise PermissionError('safety or encounter changed')
        return r,s
    def request_correction(self,ctx,eid,token):
        r,_=self._current(ctx,eid,token);r['state']='correction_requested'
        # Actual correction is a new turn processed by existing validated memory and Phase 5.
    def confirm(self,ctx,eid,token,*,trusted_explicit_confirmation=False):
        r,_=self._current(ctx,eid,token)
        if r['state']!='awaiting_confirmation' or not trusted_explicit_confirmation:raise PermissionError('explicit confirmation of exact version required')
        r['state']='confirmed';r['confirmed_at']=now()
    def prepare_doctor_payload(self,ctx,eid,token,*,trusted_destination_authorized=False,trusted_share_choice=False):
        r,s=self._current(ctx,eid,token)
        self.m._grant(ctx,s['patient_id'],'share_summary')
        if r['state']!='confirmed' or not trusted_destination_authorized or not trusted_share_choice:raise PermissionError('confirmed version, authorized destination and explicit share choice required')
        # Same canonical payload reviewed by patient; no regenerated summary. No network delivery.
        return {'payload':deepcopy(r['payload']),'sha256':r['hash'],'delivery_status':'not_sent'}
