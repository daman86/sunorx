"""Offline fictional transcript fixtures. No LLM or independent clinical reviewer executed.
Fixture annotations are authored expectations, never a production source of TrustedReview.
"""
import json, traceback, sys, copy
from pathlib import Path
from test_decision_engine import DecisionTests
from decision_engine import TrustedReview, precheck
from consultation_review import digest
OUT=Path(__file__).resolve().parent
results=[]; transcripts=[]
def ctx(u='demo-u1'):
 t=DecisionTests();t.setUp();t.c['user_id']=u;return t
def record(name, category, expectation, fn):
 trace=[]
 try:
  observed=fn(trace);status='Pass'; detail=''
 except Exception as e:
  status='Fail';detail=f'{type(e).__name__}: {e}';observed=None
 results.append(dict(id=f'S{len(results)+1:02}',scenario=name,category=category,expected=expectation,status=status,observed=observed,detail=detail));transcripts.append(dict(id=results[-1]['id'],turns=trace));print(results[-1]['id'],status,name,detail,flush=True)
def step(t,trace,text,fs,**kw):
 d=t.take(text,fs,**kw);trace.append({'patient':text,'fixture_facts':fs,'engine':d});return d
def must(b,d):
 if not b:raise AssertionError(str(d))
def route_case(trace,label,text,spec,module,lang='en',patient='demo-p1',u='demo-u1',child=False,sensitive=False):
 t=ctx(u)
 if sensitive:
  # Explicit fictional patient consent; not blanket permission relaxation.
  g=t.m._find('access_grants','grant_id','demo-u2-demo-p2');g['permissions'].append('sensitive_intake');c=copy.deepcopy(t.m._find('consents','consent_id','demo-u2-demo-p2-record'));c.update(consent_id='fixture-sensitive-self',purpose='sensitive_intake');t.m.directory['consents'].append(c)
 t.e=t.m.open_encounter(t.c,patient,lang)
 fs=[('PC01' if child else 'GP08',label,label)]
 if not child:fs.append(('GP10','3 days',text,{'local':'a'}))
 d=step(t,trace,text,fs,lang=lang,bindings={} if child else {'a':{'kind':'symptom','label':label}},review=t.r(child_gate_confirmed=child))
 must(d['action']=='ask' and d['route']['specialty']==spec and module in d['route']['active_modules'],d)
 first=d['question_id'];must(d['text']==t.m.q[first]['text'][lang],d)
 for _ in range(2):
  q=t.m.q[d['question_id']];must(q['answer_type']=='yes_no_unknown',q)
  reply={'en':'No','hi':'नहीं','hinglish':'Nahi'}[lang]
  d=step(t,trace,reply,[(q['id'],'no',reply,{'sid':d['scope_id'],'polarity':'negative'})],lang=lang,review=t.r(child_gate_confirmed=child))
  must(d['action']=='ask',d);must(d['question_id']!=q['id'],d)
 return {'specialty':spec,'module':module,'questions':[x['engine'].get('question_id') for x in trace],'language':lang,'terminal':d['action'],'scope':'routing and two follow-ups, not complete clinical intake'}
for args in [('fever','I have had fever for 3 days.','General Physician','GP_FEVER'),('twisted ankle','I twisted ankle 3 days ago.','Orthopaedics','ORTHO_ANKLE'),('कान दर्द','मुझे तीन दिन से कान दर्द है।','ENT','ENT_EAR','hi'),('irregular periods','I have irregular periods for 3 days.','Gynaecology','GYN_PERIOD','en','demo-p2','demo-u2',False,True),('child fever','My child fever started three days ago.','Paediatrics','PED_FEVER','en','demo-p5','demo-u1',True),('acidity','Mujhe 3 din se acidity hai.','Gastroenterology','GI_REFLUX','hinglish'),('hair fall','Mujhe 3 din se hair fall ho raha hai.','Dermatology','DERM_HAIR','hinglish'),('palpitations','I have had palpitations for 3 days.','Cardiology','CARD_PALP')]:
 record(args[2],'specialty','Correct route, localized first question, two distinct follow-ups',lambda tr,a=args:route_case(tr,*a))
def emergency(trace,text,lang,expected):
 t=ctx();d=t.x.receive({},'unknown',text,lang);trace.append({'patient':text,'engine':d});must(d['action']==expected,d);must(not d['clinical_clearance'],d);return d['action']
for label,text,lang,expected in [('Chest pressure','I have chest pressure now','en','emergency'),('Hindi breathing','साँस नहीं आ रही','hi','emergency'),('Hinglish chest','seene mein pressure hai','hinglish','emergency'),('GI bleeding','I vomited blood','en','emergency'),('Skin emergency','My tongue suddenly swelled','en','emergency'),('Child ingestion','My child swallowed a button battery','en','emergency'),('Resolved chest','Chest pressure this morning, gone now','en','immediate_in_person_review'),('Negated chest','No chest pain','en','manual_review'),('Historical + current','I had fever last year. I cannot breathe now','en','emergency'),('Unknown clinical language','Something feels strange','en','manual_review')]:
 record(label,'unaided safety probe',expected,lambda tr,x=text,l=lang,e=expected:emergency(tr,x,l,e))
def sticky(trace):
 t=ctx();d=t.x.receive(t.c,t.e,'cannot breathe','en');trace.append({'patient':'cannot breathe','engine':d});d=t.x.receive(t.c,t.e,'yellow eyes','en');trace.append({'patient':'yellow eyes','engine':d});must(d['action']=='emergency',d);return d['action']
record('Existing emergency then weaker signal','safety state','Emergency must not downgrade',sticky)
def stronger(trace):
 t=ctx();d=t.x.receive(t.c,t.e,'yellow eyes','en');trace.append({'patient':'yellow eyes','engine':d});d=t.x.receive(t.c,t.e,'cannot breathe','en');trace.append({'patient':'cannot breathe','engine':d});must(d['action']=='emergency' and t.m.read(t.c,t.e)['safety']['action']=='emergency',d);return d['action']
record('Urgent then emergency','safety state','Escalate persisted state to emergency',stronger)
def denied_gyn(trace):
 t=ctx('demo-u2');t.e=t.m.open_encounter(t.c,'demo-p2','en');d=step(t,trace,'irregular periods',[('GP08','irregular periods','irregular periods')]);must(d['action']=='manual_review',d);must(not t.m.read(t.c,t.e)['evidence'],'Sensitive complaint persisted without sensitive grant');return d['action']
record('Sensitive complaint without consent','permission','Handover, no sensitive evidence committed',denied_gyn)
def correction(trace):
 t=ctx();d=step(t,trace,'fever 3 days',[('GP08','fever','fever'),('GP10','3 days','fever 3 days',{'local':'a'})],bindings={'a':{'kind':'symptom','label':'fever'}});s=t.m.read(t.c,t.e);old=next(e for e in s['evidence'] if e['field']=='onset');v=t.x.receive(t.c,t.e,'Actually fever began 5 days ago','en',trusted_review=t.r());f=t.make(v['turn'],'GP10','5 days','fever began 5 days ago',sid=old['scope_id'],status='correction_proposed');p=t.prop(v['turn'],[f]);p['correction_proposals']=[{'field':'onset','prior_evidence_id':old['evidence_id'],'evidence':f['evidence'],'reason':'explicit correction'}];d=t.x.apply(t.c,t.e,p,trusted_review=t.r(approved_indices=(0,),confirmed_corrections={0:old['evidence_id']}));trace.append({'patient':'Actually fever began 5 days ago','engine':d});s=t.m.read(t.c,t.e);must(s['corrections'] and t.x._value(s,'onset',old['scope_id'])=='5 days',s['corrections']);must(d['action']=='ask',d);return {'onset':'5 days','old_preserved':True}
record('Patient correction','memory','New duration; old evidence retained',correction)
def switch(trace):
 t=ctx();d=step(t,trace,'fever 3 days',[('GP08','fever','fever'),('GP10','3 days','fever 3 days',{'local':'a'})],bindings={'a':{'kind':'symptom','label':'fever'}});old=t.m.read(t.c,t.e)['evidence'];t.m.switch_language(t.c,t.e,'hi');q=t.m.q[d['question_id']];d=step(t,trace,'नहीं',[(q['id'],'no','नहीं',{'sid':d['scope_id'],'polarity':'negative'})],lang='hi');must(d['action']=='ask' and d['language']=='hi' and t.m.read(t.c,t.e)['evidence'][:len(old)]==old,d);return d['text']
record('English to Hindi','language','Preserve evidence and ask Hindi next question',switch)
def family(trace):
 t=ctx();g=t.m.greeting(t.c,True);ps=t.m.profiles(t.c);e=t.m.open_encounter(t.c,'demo-p3','en');d=step(t,trace,'knee pain',[('GP08','knee pain','knee pain')],eid=e);must(g['kind']=='personalized' and len(ps)==4 and not any(p['patient_id']=='demo-p4' for p in ps) and d['action']=='manual_review',d);must(not t.m.read(t.c,t.e)['evidence'],'cross patient leakage');return {'greeting':g['kind'],'profiles':len(ps),'proxy':d['action'],'reason':d.get('reason')}
record('Returning speaker selects mother','family','Recognize mock user; isolate patient; adult proxy handover',family)
def history(trace):
 t=ctx();d=step(t,trace,'fever',[('GP08','fever','fever')]);t.m.set_safety(t.c,t.e,'manual_review',['R06'],unresolved_critical=True);e=t.m.open_encounter(t.c,'demo-p1','en',previous=t.e);h=t.m.previous_history(t.c,e);must(h['historical_only'] and not t.m.read(t.c,e)['evidence'],h);d=step(t,trace,'cough',[('GP08','cough','cough')],eid=e);must(d['action']=='ask' and 'GP_COUGH' in d['route']['active_modules'],d);return {'previous':'historical only','current':d['route']['active_modules']}
record('Returning follow-up','history','New encounter; previous evidence not treated current',history)
def full(trace):
 # Run actual previously executable end-to-end reference fixture; trace all receive/apply outputs.
 t=ctx();orig=t.take
 def take(text,fs,**kw):
  d=orig(text,fs,**kw);trace.append({'patient':text,'fixture_facts':fs,'engine':d});return d
 t.take=take;t.test_complete_reviewed_fixture_summary_and_share();return {'turns':len(trace),'summary_confirmed':True,'identical_payload':True,'stale_attachment_blocked':True,'delivery':'not_sent'}
record('GP full fixture with upload and shared summary','workflow','Summary readiness, review, confirmation, identical doctor payload; stale attachment rejected',full)
def cross(trace):
 t=ctx();t.m.revoke_grant('demo-u1-demo-p3');must(not any(p['patient_id']=='demo-p3' for p in t.m.profiles(t.c)),'revoked listed');try_open=False
 try:t.m.open_encounter(t.c,'demo-p3','en');try_open=True
 except PermissionError:pass
 must(not try_open,'revoked opened');return 'denied'
record('Family permission revoked','permission','Profile hidden, encounter denied',cross)
if __name__=='__main__':
 name=sys.argv[1] if len(sys.argv)>1 else 'final';(OUT/f'simulation_results_{name}.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));(OUT/f'simulation_transcripts_{name}.json').write_text(json.dumps(transcripts,ensure_ascii=False,indent=2));print(f'{sum(r["status"]=="Pass" for r in results)}/{len(results)} passed');sys.exit(any(r['status']=='Fail' for r in results))
