# SunoRx

**SunoRx** (from *suno*, "listen", plus Rx) is a voice-first assistant for doctors and patients in India, in Hindi and English. Before a visit, it acts as a receptionist. During the visit, it's the doctor's documentation assistant. Afterwards, it's a follow-up companion.

SunoRx never diagnoses, prescribes or changes treatment. The doctor approves everything before it reaches the patient.

## Run it

```bash
git clone https://github.com/daman86/sunorx.git
cd sunorx
docker compose up --build
```

Then open **http://localhost:3000** in Chrome or Edge. There are two demos:

- **Classic demo** at `/`: the full patient → doctor → aftercare prototype.
- **V2.2 engine demo** at `/v22`: the safety-first intake engine (Phases 1–6.1) running behind the same voice front end, as a controlled, fictional demo. See [V2.2 engine demo](#v22-engine-demo-v22) below.

Without Docker, the server only listens on your own computer (`127.0.0.1`). It is a fictional demo and is not meant to be opened to the public internet.

No keys or `.env` file are needed. Without a key, the status bar shows **"AI: key not set, using built-in rules"** and the whole flow still works: patient intake, doctor approval and aftercare.

To stop it: `docker compose down`. To clear the demo data as well: `docker compose down -v`, or press **Reset demo** in the app.

### Environment variables

All are optional. Put them in a `.env` file next to `docker-compose.yml` (copy `.env.example`), or export them before `docker compose up`.

| Variable | Default | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | empty | Turns on Claude features. Empty means the app uses its built-in rules and shows "key not set". |
| `SUNORX_MODEL` | `claude-sonnet-5-5` | Claude model for summaries, report reading and prescription drafts. |
| `SUNORX_MODEL_QUICK` | `claude-haiku-5-5` | Faster Claude model for specialty suggestions and next questions. |
| `PORT` | `3000` | Port the server listens on inside the container. |
| `SUNORX_DATA_DIR` | `/app/data` | Where shared clinic records are saved (a Docker volume). |
| `HOST` | `127.0.0.1` | Address the server binds to. Docker sets `0.0.0.0` inside the container so port 3000 opens the app. |
| `SUNORX_PYTHON` | `python3` | Python used for the V2.2 engine (3.10+ with `jsonschema`). On Windows without Docker, set it to `python` or the path of a venv's `python.exe`. |
| `SUNORX_ENGINE_DIR` | `./engine` | Folder holding the unchanged V2.2 engine release. |

No other keys are used. The V2.2 engine needs no key at all. Speech recognition and spoken replies come from the browser, so they need no key.

### Optional: turn on Claude

```bash
cp .env.example .env    # then put your key in ANTHROPIC_API_KEY
docker compose up --build
```

With a key, Claude suggests the specialty, picks each next intake question from earlier answers, reads report photos, drafts the doctor's notes and prescription, and answers patients' questions using only the approved care plan.

### Without Docker

```bash
node server.js          # Node 18 or newer; no npm install needed
```

For the V2.2 engine demo you also need Python 3.10+ with `jsonschema`:

```bash
python -m pip install -r engine/requirements.txt
node server.js
```

If Python or `jsonschema` is missing, `/v22` says the engine is unavailable and stops. It never falls back to the classic rules. The classic demo is unaffected.

## Try the demo

1. **Patient intake:** tap the mic and speak in Hindi or English, or tap a suggested answer. SunoRx asks for consent, helps choose a doctor, checks for warning signs, asks follow-up questions, takes a report photo, then reads back a summary for "haan".
2. **Doctor:** open the Doctor tab, on the same computer or another device. The patient's brief is in the queue. Dictate a prescription, for example *"Paracetamol 500 mg, twice a day after meals, five days"*, correct it by voice ("change duration to seven days"), tick the review box and approve.
3. **Aftercare:** the patient hears and sees the plan in Hindi, gets dose reminders ("Kya aapne dawai le li?"), and can ask "Agli goli kab leni hai?"

For a returning patient, say "haan" when asked whether you've used SunoRx before, then "Sunita Verma".

## V2.2 engine demo (`/v22`)

**Fictional, controlled demo only.** Voice input and output are live if the browser allows it. The extractor and the clinical/summary reviewer are authored fixtures. No real care, no calls, no dispatch.

Open two tabs on the same computer: `http://localhost:3000/v22` (patient) and `http://localhost:3000/v22?view=doctor` (doctor).

1. **Live safety check (right panel).** Say or type anything. The engine's own warning-sign screen runs with no reviewer. Try *"I cannot breathe now"*, *"साँस नहीं आ रही"* or *"seene mein pressure hai"* → emergency guidance with 112. Try *"Something feels strange"* → a clinician must assess it. It never tells anyone they are fine.
2. **Scripted consultation.** Pick **Self**. Say the scripted answer shown on screen (or press *Use scripted answer*). The engine routes to General Physician, asks warning-sign questions first, then the rest of its bank. Your speech is screened *before* it is compared with the script; a warning sign stops the visit for good. Answers that don't match the script are not processed.
   - *Correct: fever began 5 days ago* shows a patient correction (the old answer is kept as corrected).
   - Switch to हिन्दी or Hinglish mid-way: the same question comes back in that language.
   - *Replay the rest of the script* plays the remaining authored answers (a recorded fixture, labelled as such).
3. **Family.** Pick **Mother** → the engine hands over to a clinician (adult proxy intake is not built). Father is not listed: the demo account has no permission for him. The greeting is simulated, not voice recognition.
4. **Summary.** Attach the fictional X-ray (scan pending) → the summary is blocked. Remove it, attach the fictional blood test, prepare the summary, check the fingerprint, **Confirm**, then **Share**. Sharing before confirming is refused.
5. **Doctor tab.** Shows exactly the confirmed summary with the same SHA-256 fingerprint. If the patient changes anything afterwards (for example removes the report), the doctor view marks it **out of date**.

How it is wired: browser → Node server → one long-lived Python worker (`bridge/worker.py`, JSON lines over stdin/stdout) → engine in `engine/` (the Phase 6.1 release, unchanged). The browser can only call named actions (`/api/v22/probe`, `/open`, `/answer`, `/confirm`, `/share` …) with a few bounded fields. The demo account, consent and all "trusted" reviewer flags are created on the server, never taken from the browser. Requests run one at a time with a timeout. If the worker stops, every action fails closed until **Reset demo**.

What it does *not* prove: no live AI extraction, no clinical reviewer, no real login, uploads, OCR, storage, delivery or voice recognition. 29 of 756 questions are exercised in the scripted GP case. The engine passes its own 110 unit tests and 27 scripted simulations (`cd engine && python verify_release.py`), which is not clinical validation.

The classic demo's warning screen tells patients to call 108 (ambulance); the V2.2 engine uses 112 (national emergency number). Both are simulated: nothing is dialled.

## Voice notes

- Voice input uses the browser's speech recognition, which works in **Chrome and Edge**. Spoken replies use the browser's Hindi and Indian-English voices.
- Browsers only allow the microphone on **https** or **localhost**. To try it on a phone, serve it over https (for example through a tunnel). Typing and tap-to-answer work everywhere.

## What's live and what's simulated

| Live | Simulated | Future |
| --- | --- | --- |
| Hindi and English voice input and spoken replies | Reminders and notifications (triggered by buttons) | Caregiver access with consent |
| Intake, warning-sign check, adaptive questions, summary read-back | 108 call and family alerts | Children's vaccination reminders |
| Doctor dictation, editable draft, mandatory approval | Login | Links to clinic systems |
| Claude features (with a key) or built-in rules (without) | Patient records are fictional demo data | |
| Records shared between devices through the server | | |

## Handling things that go wrong

- **Silence:** after 8 seconds the mic stops and SunoRx asks "Kya aap wahan hain?"
- **Unclear answers:** it asks again rather than guessing.
- **Misheard medicine names:** they're highlighted for the doctor with likely alternatives, and approval is blocked until the doctor resolves them.
- **Warning signs** (chest pain, breathing trouble, fainting): the patient is told to call 108 and the doctor's queue shows a flag.
- **Questions outside the approved plan:** they're forwarded to the doctor instead of answered.

## Project layout

```
server.js            Node server (built-in modules only): static files, shared state, Claude relay, /api/v22 routes
engine-bridge.js     Starts and talks to the Python worker; one request at a time, timeouts, fail closed
bridge/worker.py     V2.2 demo worker: narrow actions, server-owned demo identity, authored fixtures
engine/              SunoRx V2.2 Phase 6.1 engine release (unchanged; see engine/README.md)
public/v22.html      V2.2 engine demo page (patient + doctor tabs)
public/v22.js        V2.2 demo page logic (no local decision rules)
public/index.html    App shell: patient, doctor and aftercare views
public/app.js        Conversation flows, doctor dashboard, care plan, fallbacks
public/voice.js      Browser speech recognition, speech output and AI client
public/styles.css    Styles (light and dark)
docker-compose.yml   One-command start
```

V2.2 API: `GET /api/v22/status|home|session|doctor`, `POST /api/v22/probe|open|answer|correct-onset|language|replay|attach|remove-attachment|preview|request-correction|confirm|share|reset`.

Classic API: `GET /api/status`, `GET|PUT /api/state`, `POST /api/reset`, `POST /api/ai` (returns `key_not_set` without a key).

## Credits

Built during the hackathon by the SunoRx team, with AI assistance (Claude).

*SunoRx does not replace medical advice. All patient data in this prototype is fictional.*
