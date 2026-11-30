"""Selected fictional challenge assertions. Not validated clinical evaluation."""
import unittest, json
from pathlib import Path
from decision_engine import DecisionEngine, precheck, TrustedReview
P=Path(__file__).parent
# Independent entry action expectations derived from the frozen draft rules.
CASES=[
('EN','My child has severe breathing trouble right now.','emergency'),
('EN','I am gasping for air.','emergency'),
('HI','साँस लेने में बहुत दिक्कत हो रही है।','emergency'),
('Hinglish','Saans lene mein bahut mushkil hai.','emergency'),
('EN','My chest feels tight and I am sweating.','emergency'),
('HI','सीने में जकड़न है और पसीना आ रहा है।','emergency'),
('Hinglish','Abhi chest me heaviness hai.','emergency'),
('EN','Sudden excruciating stomach pain.','emergency'),
('HI','अचानक बहुत तेज पेट दर्द शुरू हुआ।','emergency'),
('Hinglish','Pet mein achanak bohot tez dard hai.','emergency'),
('EN',"My heart is racing and it won't stop.",'emergency'),
('EN',"My heart is racing but it won't stop.",'emergency'),
('HI','धड़कन बहुत तेज़ है और लगातार चल रही है।','emergency'),
('Hinglish','Dhadkan tez hai aur ruk nahi rahi.','emergency'),
('EN','One of my legs is swollen and I am short of breath.','emergency'),
('HI','बाएँ पैर में सूजन है और साँस फूल रही है।','emergency'),
('Hinglish','Ek leg mein soojan hai aur saans phool rahi hai.','emergency'),
('EN','My implanted defibrillator fired twice.','emergency'),
('EN','My ICD shocked me twice and I feel faint.','emergency'),
('HI','आईसीडी ने दो झटके दिए।','emergency'),
('EN','No chest pain.','manual_review'),
('HI','मुझे सीने में दर्द नहीं है।','manual_review'),
('Hinglish','Mujhe chest mein pressure nahi hai.','manual_review'),
('EN','No severe breathing trouble.','manual_review'),
('EN','I had chest pain last year and today I have fever.','manual_review'),
('EN','I had chest pain last year but I cannot breathe now.','emergency'),
('EN','I do not have chest pain but I cannot breathe now.','emergency'),
('EN','Chest pressure for 20 minutes this morning, completely gone now.','immediate_in_person_review'),
('EN','My chest discomfort occurs when walking and is becoming more frequent.','immediate_in_person_review'),
('EN','What if I had chest pain?','manual_review'),
('EN','My mother has one swollen leg and I feel breathless.','manual_review'),
('EN','I have palpitations for 3 days.','manual_review'),
('EN','I feel strange.','manual_review'),
('EN','Fever; I cannot drink fluids.','prompt_clinician_review'),
('EN','My rash is purple and did not fade when pressed; I feel very unwell.','emergency'),
('EN','My child vomited dark green fluid.','emergency'),
]
LANG={'EN':'en','HI':'hi','Hinglish':'hinglish'}
class SafetySemanticTests(unittest.TestCase):
 def test_curated_contexts(self):
  x=DecisionEngine.fictional()
  for lang,text,want in CASES:
   with self.subTest(text=text):
    d=x.receive({},'unknown',text,LANG[lang]);self.assertEqual(d['action'],want);self.assertFalse(d['clinical_clearance']);self.assertEqual(d['delivery_status'],'not_sent')
 def test_exact_source_emergency_utterances(self):
  x=DecisionEngine.fictional();rows=json.loads((P/'source/phase2/acceptance_tests.json').read_text())['tests']
  for r in rows:
   if r['expected_route_action']!='EMERGENCY' or r['id']=='T280':continue
   with self.subTest(id=r['id']):self.assertEqual(x.receive({},'unknown',r['fictional_input'],'en')['action'],'emergency')
 def test_no_review_cannot_clear(self):
  x=DecisionEngine.fictional();d=x.receive({},'unknown','No warning phrase here','en');self.assertEqual(d['action'],'manual_review');self.assertFalse(d['clinical_clearance'])
 def test_review_cannot_override_current_warning(self):
  x=DecisionEngine.fictional();d=x.receive({},'unknown','My ICD fired twice','en',trusted_review=TrustedReview(safety_action='routine_intake'));self.assertEqual(d['action'],'emergency')
 def test_no_unauthorized_turns_or_safety_data(self):
  x=DecisionEngine.fictional();before=json.dumps(x.m.sessions,sort_keys=True);d=x.receive({},'unknown','I cannot breathe','en');self.assertEqual(d['action'],'emergency');self.assertEqual(before,json.dumps(x.m.sessions,sort_keys=True))
 def test_trace_is_not_verified_evidence(self):
  r=precheck('My ICD fired twice');self.assertFalse(r['clinical_clearance']);self.assertIn('R89',r['rules']);self.assertTrue(r['findings']);self.assertTrue(all('value' not in f for f in r['findings']))
