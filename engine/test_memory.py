import unittest,copy,json
from pathlib import Path
from memory import Memory,load,check,schema
from jsonschema import ValidationError
P=Path(__file__).parent
class Tests(unittest.TestCase):
 def setUp(self):
  self.m=Memory(P/'source/phase2',P/'source/phase3',load(P/'fictional_family.json'));self.c={'user_id':'demo-u1','authenticated':True,'speaker_confirmed':True,'private_context':True,'expires_at':'2099-01-01T00:00:00+00:00'};self.c2={**self.c,'user_id':'demo-u2'};self.e=self.m.open_encounter(self.c,'demo-p1','en')
 def turn(self,text='I am 34 years old and have had fever for three days.'):
  return self.m.record_turn(self.c,self.e,text,'en',trusted_precheck_action='routine_intake')
 def proposal(self,t,qid='GP02',value=34,unit='years',quote='34 years old',scope='case',sid=None,local=None,polarity='positive',status='reported',temporality='current'):
  p=copy.deepcopy(load(P/'source/phase3/illustrative_turns.json')[0]['output']);p['turn_id']=t['turn_id'];p['facts']=[{'field':self.m.q[qid]['field'],'question_id':qid,'scope':scope,'scope_id':sid,'proposed_local_instance':local,'value':value,'unit':unit,'time':None,'polarity':polarity,'temporality':temporality,'certainty':'explicit','status':status,'evidence':{'quote':quote,'turn_id':t['turn_id'],'speaker_id':t['speaker_id'],'subject_id':t['subject_id']},'persistence_candidate':True}];p['module_proposals']=[];return p
 def put(self,t,**kw):return self.m.apply_extract(self.c,self.e,self.proposal(t,**kw),approved_indices=[0])
 def test_01_source_counts(self):self.assertEqual((len(self.m.q),len(self.m.routes),len(self.m.rules),len(self.m.summary_fields)),(756,84,109,28))
 def test_02_profiles(self):self.assertEqual({x['patient_id'] for x in self.m.profiles(self.c)},{'demo-p1','demo-p2','demo-p3','demo-p5'})
 def test_03_unverified(self):
  c={**self.c,'authenticated':False};self.assertEqual(self.m.greeting(c,True)['kind'],'neutral');self.assertRaises(PermissionError,self.m.profiles,c)
 def test_04_shared_device(self):self.assertRaises(PermissionError,self.m.profiles,{**self.c,'private_context':False})
 def test_05_expired_session(self):self.assertRaises(PermissionError,self.m.profiles,{**self.c,'expires_at':'2020-01-01T00:00:00Z'})
 def test_06_voice_optional(self):self.assertEqual(self.m.greeting(self.c,True)['kind'],'personalized');self.assertEqual(self.m.greeting(self.c,False)['kind'],'neutral')
 def test_07_voice_revoke(self):self.m.revoke_consent('demo-voice-consent');self.assertEqual(self.m.greeting(self.c,True)['kind'],'neutral');self.assertTrue(self.m.profiles(self.c))
 def test_08_father_ungranted(self):self.assertRaises(PermissionError,self.m.open_encounter,self.c,'demo-p4','en')
 def test_09_cross_patient(self):self.assertRaises(PermissionError,self.m.read,self.c2,self.e)
 def test_10_separate_spouse(self):
  e2=self.m.open_encounter(self.c,'demo-p2','hi');self.put(self.turn());self.assertEqual(self.m.read(self.c,e2)['evidence'],[])
 def test_11_revoke_grant(self):self.m.revoke_grant('demo-u1-demo-p1');self.assertRaises(PermissionError,self.m.read,self.c,self.e)
 def test_12_revoke_consent(self):self.m.revoke_consent('demo-u1-demo-p1-record');self.assertRaises(PermissionError,self.turn)
 def test_13_read_share_separate(self):
  e=self.m.open_encounter(self.c,'demo-p3','en');self.assertRaises(PermissionError,self.m.summary_evidence,self.c,e)
 def test_14_fact_approval(self):
  t=self.turn();s=self.m.apply_extract(self.c,self.e,self.proposal(t));self.assertEqual(s['evidence'],[])
 def test_15_exact_quote(self):
  t=self.turn();self.assertRaises(ValueError,self.put,t,quote='32 years old');self.assertEqual(self.m.read(self.c,self.e)['evidence'],[])
 def test_16_wrong_subject(self):
  t=self.turn();p=self.proposal(t);p['facts'][0]['evidence']['subject_id']='demo-p2';self.assertRaises(ValueError,self.m.apply_extract,self.c,self.e,p,approved_indices=[0])
 def test_17_unit_required(self):self.assertRaises(ValueError,self.put,self.turn(),unit=None)
 def test_18_model_schema(self):
  t=self.turn();p=self.proposal(t);p['invented']=True;self.assertRaises(ValidationError,self.m.apply_extract,self.c,self.e,p,approved_indices=[0])
 def test_19_language_switch(self):
  self.put(self.turn());before=self.m.read(self.c,self.e);after=self.m.switch_language(self.c,self.e,'hinglish');self.assertEqual(before['evidence'],after['evidence']);self.assertEqual(after['language'],'hinglish')
 def test_20_scoped_symptoms(self):
  t=self.turn('fever three days and cough one day');p=self.proposal(t,qid='GP10',value='three days',unit=None,quote='fever three days',scope='symptom',local='a');p['facts'].append(self.proposal(t,qid='GP10',value='one day',unit=None,quote='cough one day',scope='symptom',local='b')['facts'][0]);s=self.m.apply_extract(self.c,self.e,p,approved_indices=[0,1],instance_bindings={'a':{'kind':'symptom','label':'fever'},'b':{'kind':'symptom','label':'cough'}});self.assertEqual(len(s['instances']),2);self.assertEqual(len(s['answers']),2)
 def test_21_scoped_medicine(self):
  t=self.turn('Took medicine A and medicine B');p=self.proposal(t,qid='M02',value='medicine A',unit=None,quote='medicine A',scope='medicine',local='a');p['facts'].append(self.proposal(t,qid='M02',value='medicine B',unit=None,quote='medicine B',scope='medicine',local='b')['facts'][0]);s=self.m.apply_extract(self.c,self.e,p,approved_indices=[0,1],instance_bindings={'a':{'kind':'medicine','label':'medicine A'},'b':{'kind':'medicine','label':'medicine B'}});self.assertEqual(len(s['answers']),2)
 def test_22_conflict(self):
  self.put(self.turn());s=self.put(self.turn('35 years old'),value=35,quote='35 years old');self.assertEqual(s['answers'][0]['status'],'conflict');self.assertEqual(len(s['evidence']),2)
 def test_23_correction(self):
  old=self.put(self.turn())['evidence'][0]['evidence_id'];t=self.turn('Correction: 35 years old');p=self.proposal(t,value=35,quote='35 years old',status='correction_proposed');p['correction_proposals']=[{'field':'age','prior_evidence_id':old,'evidence':p['facts'][0]['evidence'],'reason':'explicit correction'}];s=self.m.apply_extract(self.c,self.e,p,approved_indices=[0],confirmed_corrections={0:old});self.assertEqual(s['answers'][0]['status'],'confirmed');self.assertEqual(len(s['evidence']),2);self.assertEqual(s['corrections'][0]['old_evidence_id'],old)
 def test_24_history_no_copy(self):
  self.put(self.turn());self.m.set_safety(self.c,self.e,'manual_review',['R06'],unresolved_critical=True);e2=self.m.open_encounter(self.c,'demo-p1','en',previous=self.e);s=self.m.read(self.c,e2);self.assertEqual(s['evidence'],[]);self.assertEqual(s['safety']['status'],'not_assessed');self.assertTrue(self.m.previous_history(self.c,e2)['historical_only'])
 def test_25_cross_patient_previous(self):
  self.m.set_safety(self.c,self.e,'manual_review',['R06'],unresolved_critical=True);self.assertRaises(PermissionError,self.m.open_encounter,self.c,'demo-p2','en',previous=self.e)
 def test_26_safety_sticky(self):
  self.m.record_turn(self.c,self.e,'fictional urgent signal','en',trusted_precheck_action='emergency',rule_ids=['R88']);s=self.m.set_safety(self.c,self.e,'routine_intake',[],unresolved_critical=False);self.assertEqual(s['status'],'emergency');self.assertTrue(s['safety']['unresolved_critical']);self.assertRaises(PermissionError,self.turn)
 def test_27_subject_change(self):
  t=self.turn();p=self.proposal(t);p['subject_or_speaker_change']=True;s=self.m.apply_extract(self.c,self.e,p,approved_indices=[0]);self.assertEqual(s['status'],'paused');self.assertEqual(s['evidence'],[])
 def test_28_partner_block(self):
  t=self.turn('partner age 34 years');self.assertRaises(ValueError,self.put,t,qid='IP02',quote='34 years',unit='years')
 def test_29_replay(self):
  t=self.turn();self.put(t);self.assertRaises(ValueError,self.put,t)
 def test_30_unknown_scope(self):
  t=self.turn('fever three days');self.assertRaises(ValueError,self.put,t,qid='GP10',value='three days',unit=None,quote='fever three days',scope='symptom',sid='other-session')
 def test_31_historical_not_confirmed(self):
  s=self.put(self.turn(),temporality='historical');self.assertEqual(s['answers'][0]['status'],'unclear')
 def test_32_child_permission(self):
  e=self.m.open_encounter(self.c,'demo-p5','en');self.assertEqual(self.m.read(self.c,e)['respondent_user_id'],'demo-u1');self.assertRaises(PermissionError,self.m.open_encounter,self.c2,'demo-p5','en')
 def test_33_no_delivery_claim(self):self.assertEqual(self.m.summary_evidence(self.c,self.e)['delivery_status'],'not_sent')
 def test_34_sensitive_scope(self):
  t=self.turn('irregular cycles');self.assertRaises(PermissionError,self.put,t,qid='GM01',value='irregular',quote='irregular cycles',unit=None)
 def test_35_no_preconsent_persistence(self):
  self.m.revoke_consent('demo-u1-demo-p1-record');self.assertRaises(PermissionError,self.turn);self.assertEqual(self.m.sessions[self.e]['turns'],[])
 def test_36_question_gate(self):
  self.assertRaises(PermissionError,self.m.log_question,self.c,self.e,'GP24',None,eligible_pairs={('GP24',None)})
  self.m.set_safety(self.c,self.e,'routine_intake',[],unresolved_critical=False)
  s=self.m.log_question(self.c,self.e,'GP24',None,eligible_pairs={('GP24',None)});self.assertEqual(s['asked_questions'][0]['question_id'],'GP24')
 def test_37_clarification_once(self):
  self.m.log_clarification(self.c,self.e,'age',None);self.assertRaises(ValueError,self.m.log_clarification,self.c,self.e,'age',None)
 def test_38_sensitive_revoke_read(self):
  e=self.m.open_encounter(self.c,'demo-p2','en');t=self.m.record_turn(self.c,e,'irregular cycles','en',trusted_precheck_action='routine_intake');p=self.proposal(t,qid='GM01',value='irregular',unit=None,quote='irregular cycles');self.m.apply_extract(self.c,e,p,approved_indices=[0]);self.m.revoke_consent('demo-u1-demo-p2-sensitive_intake');self.assertRaises(PermissionError,self.m.read,self.c,e)
 def test_39_route_provenance(self):
  s=self.put(self.turn());eid=s['evidence'][0]['evidence_id'];self.assertRaises(ValueError,self.m.set_route,self.c,self.e,'General Physician',['fake'],[eid]);self.assertEqual(self.m.set_route(self.c,self.e,'General Physician',['GP_FEVER'],[eid])['route']['active_modules'],['GP_FEVER'])
if __name__=='__main__':unittest.main(verbosity=2)
