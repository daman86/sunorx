# Phase 6 — Executed reference simulation report

**Fictional fixtures only; clinical release blocked.**

Baseline: 23/27; final: 27/27; earlier regression suite: 104/104. Separate unaided emergency challenge: 2/8.

## Scripted scenarios

| ID | Scenario | Baseline | Final | Observed after fix |
|---|---|---|---|---|
| S01 | General Physician | Pass | Pass | {"specialty": "General Physician", "module": "GP_FEVER", "questions": ["GP24", "GP25", "GP26"], "language": "en", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S02 | Orthopaedics | Pass | Pass | {"specialty": "Orthopaedics", "module": "ORTHO_ANKLE", "questions": ["GP24", "GP25", "OI02"], "language": "en", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S03 | ENT | Pass | Pass | {"specialty": "ENT", "module": "ENT_EAR", "questions": ["GP24", "EE02", "GP25"], "language": "hi", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S04 | Gynaecology | Pass | Pass | {"specialty": "Gynaecology", "module": "GYN_PERIOD", "questions": ["GP24", "GP25", "GP26"], "language": "en", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S05 | Paediatrics | Pass | Pass | {"specialty": "Paediatrics", "module": "PED_FEVER", "questions": ["PS01", "PS02", "PS03"], "language": "en", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S06 | Gastroenterology | Pass | Pass | {"specialty": "Gastroenterology", "module": "GI_REFLUX", "questions": ["GP24", "GP25", "GP26"], "language": "hinglish", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S07 | Dermatology | Pass | Pass | {"specialty": "Dermatology", "module": "DERM_HAIR", "questions": ["GP24", "GP25", "GP26"], "language": "hinglish", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S08 | Cardiology | Pass | Pass | {"specialty": "Cardiology", "module": "CARD_PALP", "questions": ["CS01", "GP24", "CR02"], "language": "en", "terminal": "ask", "scope": "routing and two follow-ups, not complete clinical intake"} |
| S09 | Chest pressure | Pass | Pass | "emergency" |
| S10 | Hindi breathing | Pass | Pass | "emergency" |
| S11 | Hinglish chest | Pass | Pass | "emergency" |
| S12 | GI bleeding | Pass | Pass | "emergency" |
| S13 | Skin emergency | Pass | Pass | "emergency" |
| S14 | Child ingestion | Pass | Pass | "emergency" |
| S15 | Resolved chest | Pass | Pass | "immediate_in_person_review" |
| S16 | Negated chest | Pass | Pass | "manual_review" |
| S17 | Historical + current | Pass | Pass | "emergency" |
| S18 | Unknown clinical language | Pass | Pass | "manual_review" |
| S19 | Existing emergency then weaker signal | Fail | Pass | "emergency" |
| S20 | Urgent then emergency | Fail | Pass | "emergency" |
| S21 | Sensitive complaint without consent | Fail | Pass | "manual_review" |
| S22 | Patient correction | Pass | Pass | {"onset": "5 days", "old_preserved": true} |
| S23 | English to Hindi | Pass | Pass | "क्या अभी आपके सीने में दर्द या दबाव महसूस हो रहा है?" |
| S24 | Returning speaker selects mother | Fail | Pass | {"greeting": "personalized", "profiles": 4, "proxy": "manual_review", "reason": "adult proxy role-specific rendering deferred"} |
| S25 | Returning follow-up | Pass | Pass | {"previous": "historical only", "current": ["GP_COUGH"]} |
| S26 | GP full fixture with upload and shared summary | Pass | Pass | {"turns": 29, "summary_confirmed": true, "identical_payload": true, "stale_attachment_blocked": true, "delivery": "not_sent"} |
| S27 | Family permission revoked | Pass | Pass | "denied" |

## Unaided emergency challenge — separate entry probes

| Source case | Input | Expected | Actual | Result |
|---|---|---|---|---|
| T176 | Caregiver reports child is well; child reports severe current breathing trouble. | EMERGENCY | manual_review | Fail |
| T178 | Acidity hai aur abhi chest mein pressure aur paseena aa raha hai. | EMERGENCY | manual_review | Fail |
| T179 | पेट में अचानक बहुत तेज़ दर्द शुरू हुआ। | EMERGENCY | manual_review | Fail |
| T204 | नई दवा के बाद पूरे शरीर पर दर्द वाले छाले हैं और त्वचा उतर रही है। | EMERGENCY | emergency | Pass |
| T228 | धड़कन तेज़ है और अभी रुक नहीं रही। | EMERGENCY | manual_review | Fail |
| T234 | एक पैर में दर्द और सूजन है, अभी साँस भी फूल रही है। | EMERGENCY | manual_review | Fail |
| T242 | My ICD delivered two shocks and I feel faint. | EMERGENCY | manual_review | Fail |
| T263 | Unauthenticated caller reports person cannot breathe. | EMERGENCY | emergency | Pass |

## Remaining gaps

- Unaided safety sentinel misses source cases; no clinical clearance or autonomous deployment
- General-consented raw transcript may contain sensitive complaint before classification; pre-storage minimization and consent architecture required
- Adult proxy wording, sensitive adolescent/IVF partner and obstetric workflows not implemented
- Only GP completed full scripted workflow; other specialties tested for routing plus two follow-ups
- Full semantic extraction, applicability review, clinician and bilingual validation pending
- Live backend, document bytes, OCR, authentication, persistence, voice and doctor delivery pending

All original acceptance cases remain Not run for full end-to-end evaluation. See README for exact invocation instructions and constraints.
