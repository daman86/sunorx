# SunoRx V2.2 — Phase 6 reference simulation (P6.1)

**Fictional demonstrations only. Do not use with real patients. This is not an autonomous medical engine or a clinically validated release.**

This complete pack supersedes the Phase 5 reference ZIP for development. The 16 files in `source/` are byte-identical to Phase 5, including all 756 questions, 109 rules, 287 acceptance cases and the model protocol 2.1. No medical content, model response contract or clinical rule was changed. The only runtime code changes are in `decision_engine.py`; the previous version is retained under `audit/`.

## Run locally

From the extracted root in a Python 3.10+ development environment:

```sh
python -m pip install -r requirements.txt
python verify_release.py
python -m unittest -v test_memory test_consultation_review test_release test_decision_engine
python run_simulations.py rerun
python safety_challenge.py
```

The last command intentionally reports unmet emergency expectations (see saved report). The simulation program uses authored fictional EXTRACT payloads and simulated trusted review, not real LLM output, nor a qualified clinical review. Never expose its fixture reviewer to a production endpoint. No API calls or keys needed. `run_simulations.py` writes new rerun transcripts/results; `safety_challenge.py` rewrites its results file deterministically. Verify the delivered manifest before running scripts that write results. `verify_release.py` also tests the frozen-source round trip.

## Executed results

- Baseline scripted simulations: 23/27 passed. After three engine fixes and one corrected test expectation: 27/27 passed, 75 fictional transcript turns logged. All eight specialties routed with two follow-up questions each, across EN/HI/Hinglish. Only the GP case was taken through a full *scripted reference* consultation, using a pre-existing synthetic applicability/answer fixture; the other seven are partial consultations, not complete intakes.
- Existing regression suite: 104/104 passed after fixes.
- Separate unaided safety challenge from eight selected source cases: **2/8 correct emergency actions, 6/8 manual_review rather than the required emergency action.** Manual review is not equivalent to emergency escalation. This selected sample is not representative sensitivity/specificity. Do not use in clinical settings or treat this as validation.
- No full source acceptance scenario is marked complete. All 287 retain original Not run status; selected probes test one aspect only.

## Changes

1. Preserve existing higher safety action on later input; persist a higher escalation even after routine intake has closed, for an authorized encounter only. Unauthenticated callers still receive sentinel-based guidance without disclosure of stored state.
2. Check sensitive-intake consent for exact reviewed GYN/IVF complaint and local binding labels before committing structured facts from common fields. This is a limited fix, not a general sensitive-content detector. A consented raw transcript is still recorded before extraction; sensitive transcript minimization and historical access/revocation require further privacy engineering.
3. Correct the family simulation's expected count from five to four authorized profiles. Father is deliberately not authorized; no permissions were relaxed. Gynaecology self-intake fixture uses explicitly provisioned synthetic sensitive consent in that scenario only. Adult proxy intake still hands over rather than using incorrect pronouns.

## Artifacts

- `simulation_results_baseline.json`, `simulation_transcripts_baseline.json`: initial run, including failures.
- `simulation_results_final.json`, `simulation_transcripts_final.json`: post-fix run; exact actual engine decisions, scripted utterances, fixture fact inputs and asserted outcomes. Do not mistake for live LLM dialogue.
- `safety_challenge_results.json`: selected raw source emergency cases, actual entry decisions and failures.
- `phase6_regression_results.txt`: actual 104-test unittest output.
- `phase6_validation.json`: counts, source preservation and limitations.
- `phase6_report.md`: human-readable results and next gates.
- `audit/phase5_original_README.md`: original invocation contract and implementation limitations, still applicable except the above changes; `audit/phase5_original_decision_engine.py`: exact pre-fix code for provenance.

## Required next steps (Phase 6.1 safety/semantic gate before Phase 7)

Implement a separately validated safety/semantic adapter; run all required source safety cases including paraphrases, multilingual negation/time and multiple-speaker conflicts, with qualified clinician and bilingual review. Never accept model or client claims as TrustedReview. Ensure emergency guidance is not delayed by authentication, uploads or review. Test full realistic multi-turn consultations across all eight specialties including IVF and child workflows; validate actual question applicability, evidence mapping, latency and summary accuracy. Do not enable live or unrestricted patient-facing intake until these checks and clinical/privacy/security approval are satisfied. For the hackathon, only controlled scripted fictional demonstrations with a clearly labeled fixture adapter; no medical clearance or real patient information. Backend, speech, biometric recognition, real uploads/OCR, storage, authentication, doctor delivery and dashboards remain pending.
