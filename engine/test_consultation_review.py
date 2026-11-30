import unittest
from pathlib import Path
from memory import Memory,load
from consultation_review import ConsultationReview,digest
P=Path(__file__).parent
class ReviewTests(unittest.TestCase):
 def setUp(self):
  self.m=Memory(P/'source/phase2',P/'source/phase3',load(P/'fictional_family.json'));self.c={'user_id':'demo-u1','authenticated':True,'speaker_confirmed':True,'private_context':True,'expires_at':'2099-01-01T00:00:00+00:00'};self.e=self.m.open_encounter(self.c,'demo-p1','en');self.r=ConsultationReview(self.m);self.m.set_safety(self.c,self.e,'routine_intake',[],unresolved_critical=False)
  self.items=[{'field':'raw_complaint','text_en':'Not yet provided','evidence_ids':[],'status':'unknown'}]
 def upload(self,**kw):
  d=dict(blob_ref='fixture:report',mime='application/pdf',sha256='a'*64,size_bytes=200,category='lab_report',scan_status='clean',trusted_upload_consent=True,trusted_subject_confirmed=True);d.update(kw);return self.r.register_attachment(self.c,self.e,**d)
 def preview(self,ids=(),**kw):
  d=dict(trusted_semantic_approval=True,trusted_review_audience=True,trusted_sufficiency=True);d.update(kw);return self.r.create_preview(self.c,self.e,self.items,ids,**d)
 def confirm(self,p):self.r.confirm(self.c,self.e,p['sha256'],trusted_explicit_confirmation=True)
 def send(self,p):return self.r.prepare_doctor_payload(self.c,self.e,p['sha256'],trusted_destination_authorized=True,trusted_share_choice=True)
 def test_exact_version(self):
  a=self.upload();p=self.preview([a['attachment_id']]);self.confirm(p);d=self.send(p);self.assertEqual(p['payload'],d['payload']);self.assertEqual(digest(d['payload']),p['sha256']);self.assertEqual(d['delivery_status'],'not_sent')
 def test_no_upload_needed(self):self.assertEqual(self.preview()['payload']['attachments'],[])
 def test_no_consent(self):self.assertRaises(PermissionError,self.upload,trusted_upload_consent=False)
 def test_wrong_subject(self):self.assertRaises(PermissionError,self.upload,trusted_subject_confirmed=False)
 def test_pending_scan(self):a=self.upload(scan_status='pending');self.assertRaises(ValueError,self.preview,[a['attachment_id']])
 def test_bad_format(self):self.assertRaises(ValueError,self.upload,mime='application/x-executable')
 def test_share_before_confirm(self):self.assertRaises(PermissionError,self.send,self.preview())
 def test_correction_invalidates(self):p=self.preview();self.r.request_correction(self.c,self.e,p['sha256']);self.assertRaises(PermissionError,self.confirm,p)
 def test_turn_invalidates(self):p=self.preview();self.confirm(p);self.m.record_turn(self.c,self.e,'fictional correction','en',trusted_precheck_action='routine_intake');self.assertRaises(PermissionError,self.send,p)
 def test_attachment_change_invalidates(self):p=self.preview();self.confirm(p);self.upload();self.assertRaises(PermissionError,self.send,p)
 def test_remove_invalidates(self):a=self.upload();p=self.preview([a['attachment_id']]);self.confirm(p);self.r.remove_attachment(self.c,self.e,a['attachment_id']);self.assertRaises(PermissionError,self.send,p)
 def test_no_internal_field(self):self.items[0]['field']='identity_access_audit';self.assertRaises(ValueError,self.preview)
 def test_no_unsupported_fact(self):self.items[0]['status']='reported';self.assertRaises(ValueError,self.preview)
 def test_revoked_share(self):p=self.preview();self.confirm(p);self.m.revoke_consent('demo-u1-demo-p1-share_summary');self.assertRaises(PermissionError,self.send,p)
 def test_safety(self):self.m.set_safety(self.c,self.e,'emergency',['R88'],unresolved_critical=True);self.assertRaises(PermissionError,self.preview);self.assertRaises(PermissionError,self.upload)
 def test_cross_patient(self):a=self.upload();e2=self.m.open_encounter(self.c,'demo-p2','en');self.m.set_safety(self.c,e2,'routine_intake',[],unresolved_critical=False);self.assertRaises(ValueError,self.r.create_preview,self.c,e2,self.items,[a['attachment_id']],trusted_semantic_approval=True,trusted_review_audience=True,trusted_sufficiency=True)
if __name__=='__main__':unittest.main(verbosity=2)
