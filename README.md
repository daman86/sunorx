# SunoRx

**SunoRx** (from *suno*, "listen", plus Rx) is a voice-first assistant for doctors and patients in India, in Hindi and English. Before a visit, it acts as a receptionist. During the visit, it's the doctor's documentation assistant. Afterwards, it's a follow-up companion.

SunoRx never diagnoses, prescribes or changes treatment. The doctor approves everything before it reaches the patient.

## Run it

```bash
docker compose up --build
```

Then open **http://localhost:3000** in Chrome or Edge.

No keys are needed. Without a key, the status bar shows **"AI: key not set, using built-in rules"** and every screen still works.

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

## Try the demo

1. **Patient intake:** tap the mic and speak in Hindi or English, or tap a suggested answer. SunoRx asks for consent, helps choose a doctor, checks for warning signs, asks follow-up questions, takes a report photo, then reads back a summary for "haan".
2. **Doctor:** open the Doctor tab, on the same computer or another device. The patient's brief is in the queue. Dictate a prescription, for example *"Paracetamol 500 mg, twice a day after meals, five days"*, correct it by voice ("change duration to seven days"), tick the review box and approve.
3. **Aftercare:** the patient hears and sees the plan in Hindi, gets dose reminders ("Kya aapne dawai le li?"), and can ask "Agli goli kab leni hai?"

For a returning patient, say "haan" when asked whether you've used SunoRx before, then "Sunita Verma".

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
server.js            Node server (built-in modules only): static files, shared state, Claude relay
public/index.html    App shell: patient, doctor and aftercare views
public/app.js        Conversation flows, doctor dashboard, care plan, fallbacks
public/voice.js      Browser speech recognition, speech output and AI client
public/styles.css    Styles (light and dark)
docker-compose.yml   One-command start
```

API: `GET /api/status`, `GET|PUT /api/state`, `POST /api/reset`, `POST /api/ai` (returns `key_not_set` without a key).

*SunoRx does not replace medical advice. All patient data in this prototype is fictional.*
