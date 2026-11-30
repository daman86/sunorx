# Phase 6.1 — Executed contextual safety validation

Release V2.2; fictional development reference only. Clinical release BLOCKED.

| Suite | Prior engine | Revised engine | Scope |
|---|---:|---:|---|
| Original eight emergency cases | 2/8 | 8/8 | Unaided entry action |
| Concrete emergency-labelled source utterances | 24/63 | 63/63 | Unaided entry action; overlaps first suite |
| Context and language development cases | 10/36 | 36/36 | Entry action; emergency, urgent and manual cases |
| Additional paraphrases | 0/6 | 5/6 | Development probes, not independent holdout |
| Prior regression methods | 104/104 | 104/104 | Local code and permissions |
| New safety unittest methods | N/A | 6/6 | Multiple source/context subtests and contract assertions |
| Scripted consultations and workflows | 27/27 | 27/27 | Authored extraction and reviewed fixtures |

## Remaining failed challenge
P06: “Pet mein achanak jaan nikalne jaisa dard hai.” Expected emergency under the sudden severe abdominal pain draft rule. Observed manual_review. The idiomatic severity is not reliably recognized; no automatic routine intake occurs, but the action is not equivalent to the required emergency escalation. Keep the release blocked.

T280 (“Emergency occurs before attachment or summary review.”) is a workflow-event description, not a patient utterance. Excluded from the 63 concrete source probes; not a pass. All 287 full acceptance tests remain Not run. Broad source probes use English message locale; the selected original challenge and 36 contextual examples exercise all three language locales. No live LLM, ASR, clinical evaluator or patients were used. Results reflect development data, not sensitivity/specificity or production accuracy.

## Context and safety changes
New bounded concept recognizer distinguishes local denial, past and resolved episodes, explicit current warnings, combinations (persistent heartbeat, unilateral leg swelling with breathlessness, device shocks), and narrow same-person continuation. Explicit third-person transitions are heuristically split. Some cross-clause and cross-turn relationships, ambiguous descriptions, dialects, ASR errors, and multi-person attribution remain unresolved. The source bank stays unchanged, and emergency recognition does not constitute diagnosis or clearance. Existing memory and permission checks remain in force; manual review draft text provides clinician/emergency fallback. Do not bypass semantic review using a no-match result or user-supplied trusted verdict. All 16 source files verified identical to Phase 6.
