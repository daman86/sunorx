# SunoRx V2.2 — Phase 6.1 contextual safety reference

**Fictional, controlled development only. Do not deploy for clinical or unrestricted patient-facing use.**

This consolidated release contains Phases 1–6.1. The 16 files in `source/` are byte-identical to Phase 6, including 756 medical questions, 109 rules, 287 acceptance scenarios and wire protocol 2.1. The revised `decision_engine.py` imports `safety_semantics.py`; both are required. Historical reports and fixtures are retained for audit, not as current release claims.

## Run locally
Python 3.10+; from the extracted root:

```sh
python -m pip install -r requirements.txt
python verify_release.py
python -m unittest -v test_memory test_consultation_review test_release test_decision_engine test_safety_semantics
python run_simulations.py rerun
python safety_challenge.py
```

Verify hashes before running commands that rewrite result files. No API key is needed. The scripted simulations use authored extraction and reviewer fixtures, not actual LLM output or qualified clinical review. Do not expose fixture reviewers or trusted verdicts to model/client endpoints.

## Changes and results
- Multilingual warning-concept matching with clause-level contextual heuristics, local negation, history and resolution handling, symptom combinations, narrowly scoped recurrence and continuation recognition, and explicit subject-change heuristics. Legacy sentinels remain. Rule IDs are grounded in the frozen bank; no source rules changed. The pattern recognizer is not general semantic understanding and can over- or under-escalate.
- Unresolved manual review now has a draft localized message that recommends clinician contact and emergency assistance if severe symptoms/immediate danger. Language and clinical wording require review. No dispatch or delivery claim.
- Highest action takes precedence; independent sentinel hits cannot be downgraded by a trusted fixture verdict. No-match never clears a case without independent review; no emergency guidance waits for authentication. Findings are normalized-input concept offsets, not approved facts, identities or evidence quotes. Do not persist them as verified medical evidence.
- Original emergency entry challenge 2/8 → 8/8; concrete source emergency entry probes 24/63 → 63/63. T280 is an abstract workflow event and is excluded from literal utterance probes, not marked passed. These are development examples, not independent holdout data.
- Context and multilingual development cases 10/36 → 36/36. Additional paraphrases used during development 0/6 → 5/6; P06 remains a missed emergency idiom. Manual review stops routine intake but is not the expected emergency action.
- 104 prior + 6 new unittest methods = 110/110 passed. New methods include multiple subtests (36 contextual examples, 63 concrete source entries). 27/27 scripted simulations pass. Do not add overlapping suites together as unique cases or claim any full source acceptance scenario passed.

## Read these artifacts
`phase6_1_report.md`, `phase6_1_validation.json`, `phase6_1_test_results.txt`, `phase6_1_source_emergency_results.json`, `phase6_1_context_cases_results.json`, `phase6_1_additional_paraphrases_results.json`, `simulation_results_phase6_1.json`, `simulation_transcripts_phase6_1.json`, `safety_challenge_results.json`. Exact baseline recognizer preserved under `audit/phase6_original_decision_engine.py`; earlier limitations under `audit/phase6_original_README.md` and `phase6_report.md`.

## Release gates and developer handoff
Keep real intake disabled. Semantic extraction and clinical reviewer approval remain external server-side dependencies. Do not construct TrustedReview from client or unvalidated model output. Validate the meaning, time, subject, uncertainty and scope of candidate facts independently before persistence. Clinical and bilingual reviewers must approve the actual rules and user-facing language, with a separately authored held-out multilingual benchmark, emergency and non-emergency cases, dialect/ASR errors, interrupted calls, ambiguous pronouns, conflicting speakers and multi-turn combinations. Test complete eight-specialty/IVF consultations, all 287 source acceptance scenarios, and end-to-end safety, permission and privacy enforcement. Sensitive raw transcript minimization remains unresolved. Production authentication, persistent storage, real uploads/OCR, speaker recognition, doctor delivery, backend and voice are not implemented. For the hackathon only use explicitly labelled fictional fixtures and do not claim an autonomous medical system.
