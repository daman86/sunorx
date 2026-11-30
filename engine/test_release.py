import unittest, json, zipfile
from pathlib import Path
from jsonschema import Draft202012Validator
from memory import Memory,load
from consultation_review import ConsultationReview,digest
P=Path(__file__).parent; D=P/'source/phase2'; M=P/'source/phase3'
class ReleaseTests(unittest.TestCase):
 def test_frozen_questions_and_routes(self):
  with zipfile.ZipFile(P/'audit/frozen_v2.1_source.zip') as z:
   for name in ['knowledge_bank.json','routing.json','identity_architecture.json','sources.json','start_here.json']:
    f=next(x for x in z.namelist() if x.endswith('/'+name)); self.assertEqual(z.read(f),(D/name).read_bytes())
 def test_original_rules_fields_and_tests(self):
  with zipfile.ZipFile(P/'audit/frozen_v2.1_source.zip') as z:
   for name,key,n in [('intelligence_rules.json','rules',102),('summary_schema.json','fields',28),('acceptance_tests.json','tests',265)]:
    f=next(x for x in z.namelist() if x.endswith('/'+name));self.assertEqual(json.loads(z.read(f))[key],load(D/name)[key][:n])
 def test_model_schema_examples(self):
  schema=load(M/'response_schema.json');Draft202012Validator.check_schema(schema);self.assertEqual(schema['properties']['pack_version']['const'],'2.1')
  for x in load(M/'illustrative_turns.json'):Draft202012Validator(schema).validate(x['output'])
 def test_shared_envelope(self):
  m=Memory(D,M,load(P/'fictional_family.json'));c={'user_id':'demo-u1','authenticated':True,'speaker_confirmed':True,'private_context':True,'expires_at':'2099-01-01T00:00:00+00:00'};eid=m.open_encounter(c,'demo-p1','en');m.set_safety(c,eid,'routine_intake',[],unresolved_critical=False);r=ConsultationReview(m)
  a=r.register_attachment(c,eid,blob_ref='fixture:report',mime='application/pdf',sha256='a'*64,size_bytes=200,category='lab_report',scan_status='clean',trusted_upload_consent=True,trusted_subject_confirmed=True)
  p=r.create_preview(c,eid,[{'field':'raw_complaint','text_en':'Not yet provided','evidence_ids':[],'status':'unknown'}],[a['attachment_id']],trusted_semantic_approval=True,trusted_review_audience=True,trusted_sufficiency=True)
  s=load(P/'shared_summary_schema.json');Draft202012Validator.check_schema(s);v=Draft202012Validator(s);v.validate(p);r.confirm(c,eid,p['sha256'],trusted_explicit_confirmation=True);d=r.prepare_doctor_payload(c,eid,p['sha256'],trusted_destination_authorized=True,trusted_share_choice=True);v.validate(d);self.assertEqual(p['payload'],d['payload']);self.assertEqual(digest(d['payload']),p['sha256'])
 def test_active_dataset_consistency(self):
  f=load(D/'sunorx_v2.2.json');pairs={'knowledge_bank':'questions','routing':'routes','intelligence_rules':'rules','engine_flow':'stages','identity_architecture':'components','summary_schema':'fields','acceptance_tests':'tests','sources':'sources','start_here':'entries'}
  for name,key in pairs.items():self.assertEqual(f[key],load(D/(name+'.json'))[key])
  self.assertEqual(f['workflow_extension'],load(D/'flow_extension.json'));self.assertEqual(len(f['questions']),756);self.assertEqual(len(set(q['id'] for q in f['questions'])),756);self.assertEqual(len(f['rules']),109);self.assertEqual(len(set(x['id'] for x in f['rules'])),109);self.assertEqual(len(f['tests']),287);self.assertEqual(len(set(x['id'] for x in f['tests'])),287);self.assertTrue(all(t['status']=='Not run' for t in f['tests']))
  for q in f['questions']:self.assertEqual(q['ask_condition'],json.loads(q['ask_condition_raw']));self.assertEqual(set(q['text']),{'en','hi','hinglish'});self.assertTrue(all(q['text'].values()))
 def test_prompt_extension_and_catalog(self):
  text=(M/'master_prompt.txt').read_text();core=(M/'prompt_core.txt').read_text();self.assertTrue(text.startswith(core));self.assertIn('R103–R109',text);self.assertIn('wire protocol pack_version remains "2.1"',text);self.assertIn('same reviewed canonical summary',text)
  for r in load(D/'intelligence_rules.json')['rules'][-7:]:self.assertIn(r['requirement'],core)
  for t in load(D/'acceptance_tests.json')['tests'][265:]:
   if t['reference_unit_test']:self.assertIn('def '+t['reference_unit_test']+'(', (P/'test_consultation_review.py').read_text())
if __name__=='__main__':unittest.main(verbosity=2)
