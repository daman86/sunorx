"""SunoRx V2.2 demo bridge — a long-lived local worker that Node talks to over
JSON lines (one request per line on stdin, one reply per line on stdout).

FICTIONAL, CONTROLLED DEMO ONLY. Not a clinical system, not a public API.

What this file does:
  * Loads the unchanged Phase 6.1 engine from ../engine (or the path given as argv[1]).
  * Provisions ONE fictional demo account (demo-u1) server-side. The browser never
    sends identity, consent, reviewer or "trusted" flags; it can only name an op.
  * Live speech is used two ways:
      - "probe": the engine's unaided safety screen. Emergency -> 112 guidance,
        anything else -> manual review. Never "safe", never routine intake.
      - scripted consultation: speech is accepted only when it matches the
        authored fixture answer for the current question. The fixture is the
        stand-in for the external extractor and clinical reviewer, and it is
        labelled as such. Anything else is not processed.
  * Every warning sign wins: speech is screened BEFORE it is compared with the
    script, and an escalation locks the encounter (sticky) until reset.
"""
import sys, json, re, hashlib, unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

ENGINE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'engine'
sys.path.insert(0, str(ENGINE))
from decision_engine import DecisionEngine, TrustedReview, precheck, HANDOVER, NEG, YES, norm  # noqa: E402
from consultation_review import digest  # noqa: E402
from memory import load  # noqa: E402

LANGS = ('en', 'hi', 'hinglish')
ESCALATE = {'emergency', 'immediate_in_person_review', 'prompt_clinician_review'}
MAX_TEXT = 500
RELEASE = load(ENGINE / 'release.json')
BASE_PROPOSAL = load(ENGINE / 'source/phase3/illustrative_turns.json')[0]['output']

# ---------- authored fixture script (fictional) ----------
COMPLAINT = {
    'en': {'text': 'I have had fever for 3 days.', 'label': 'fever'},
    'hi': {'text': 'मुझे 3 दिन से बुखार है।', 'label': 'बुखार'},
    'hinglish': {'text': 'Mujhe 3 din se bukhar hai.', 'label': 'bukhar'},
}
CORRECTION = {
    'en': 'Actually, the fever began 5 days ago.',
    'hi': 'असल में बुखार 5 दिन पहले शुरू हुआ था।',
    'hinglish': 'Actually bukhar 5 din pehle shuru hua tha.',
}
PROXY = {
    'en': {'text': 'She has knee pain.', 'label': 'knee pain'},
    'hi': {'text': 'उन्हें घुटने में दर्द है।', 'label': 'घुटने में दर्द'},
    'hinglish': {'text': 'Unhe ghutne mein dard hai.', 'label': 'ghutne mein dard'},
}
# Same authored answers as the Phase 6.1 S26 full GP fixture.
SPECIFIC = {'GP01': 'Demo Patient', 'GP05': 'male', 'GP04': 'first', 'GP09': 'none',
            'GP20': 'No change in usual activities', 'GP22': 'yes', 'GP14': 'same', 'GP15': 'mild',
            'F04': 'comes and goes', 'M09': 'none', 'MH01': 'none', 'MH09': 'none', 'MH12': 'none'}
SAY = {  # what the patient says for a normalised value, per language
    'no': {'hi': 'नहीं', 'hinglish': 'Nahi'},
    'none': {'hi': 'कुछ नहीं', 'hinglish': 'Kuch nahi'},
    'yes': {'hi': 'हाँ', 'hinglish': 'Haan'},
    'male': {'hi': 'पुरुष', 'hinglish': 'Male'},
    'first': {'hi': 'पहली बार', 'hinglish': 'Pehli baar'},
    'same': {'hi': 'वैसा ही है', 'hinglish': 'Waisa hi hai'},
    'mild': {'hi': 'हल्का', 'hinglish': 'Halka'},
    'comes and goes': {'hi': 'आता-जाता है', 'hinglish': 'Aata-jaata hai'},
    'No change in usual activities': {'hi': 'रोज़ के कामों में कोई बदलाव नहीं', 'hinglish': 'Roz ke kaam mein koi badlav nahi'},
}
NO_WORDS = set(NEG) | {'none', 'nothing', 'no nothing', 'कुछ नहीं', 'kuch nahi', 'kuchh nahi', 'nahi hai', 'नहीं है'}
YES_WORDS = set(YES) | {'yes', 'haan ji', 'हाँ जी', 'ji haan', 'yes it is'}
NUM = {'three': '3', 'five': '5', 'तीन': '3', 'पाँच': '5', 'पांच': '5', 'teen': '3', 'paanch': '5', 'panch': '5'}
FIXTURE_FILES = {
    'cbc': dict(blob_ref='fixture:cbc-report-demo', mime='application/pdf', size_bytes=48213, category='lab_report',
                reported_date='2026-11-27', scan_status='clean', label='Blood test (CBC) — fictional PDF'),
    'xray': dict(blob_ref='fixture:chest-xray-demo', mime='image/jpeg', size_bytes=812044, category='imaging_report',
                 reported_date='2026-11-20', scan_status='pending', label='Chest X-ray photo — fictional, scan still pending'),
}
PROFILE_NOTES = {'demo-p1': 'Full scripted consultation', 'demo-p3': 'Proxy hand-over demo'}


def loose(s):
    # Drop punctuation/symbols only; keep Devanagari vowel signs (they are not \w in Python).
    s = ''.join(' ' if unicodedata.category(ch)[0] in 'PS' else ch for ch in norm(s))
    return ' '.join(NUM.get(w, w) for w in s.split())


def say(value, lang):
    return SAY.get(value, {}).get(lang, value)


# ---------- server-owned state ----------
X = None
CTX = None
S = None
PUBLISHED = None


def fresh():
    global X, CTX, S, PUBLISHED
    X = DecisionEngine.fictional(ENGINE)
    # Trusted context provisioned by the server for the fictional demo account only.
    # Not authentication; never built from browser data.
    CTX = {'user_id': 'demo-u1', 'authenticated': True, 'speaker_confirmed': True, 'private_context': True,
           'expires_at': (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()}
    S = None
    PUBLISHED = None


def pub(d):
    """Only these engine fields ever leave the worker."""
    keep = ('action', 'question_id', 'scope_id', 'text', 'language', 'message', 'rule_ids', 'reason', 'deferred')
    out = {k: d[k] for k in keep if k in d}
    if isinstance(d.get('route'), dict):
        out['route'] = {'specialty': d['route'].get('specialty'), 'active_modules': d['route'].get('active_modules', [])}
    if 'pending_blockers' in d:
        out['pending_blockers'] = len(d['pending_blockers'])
    out['clinical_clearance'] = False
    return out


def log(role, text, **meta):
    S['log'].append({'role': role, 'text': text, **meta})


def need_session(*phases):
    if S is None:
        raise PermissionError('no open demo encounter')
    if phases and S['phase'] not in phases:
        raise PermissionError('not available at this step (' + S['phase'] + ')')


def make_fact(turn, qid, value, quote, *, sid=None, local=None, polarity='positive', status='reported'):
    q = X.m.q[qid]
    return {'field': q['field'], 'question_id': qid, 'scope': q['field_scope'], 'scope_id': sid,
            'proposed_local_instance': local, 'value': value, 'unit': None, 'time': None, 'polarity': polarity,
            'temporality': 'current', 'certainty': 'explicit', 'status': status,
            'evidence': {'quote': quote, 'turn_id': turn['turn_id'], 'speaker_id': turn['speaker_id'],
                         'subject_id': turn['subject_id']},
            'persistence_candidate': True}


def scripted_turn(transcript, build, review_kwargs):
    """receive (safety first) -> authored extraction -> authored reviewer verdict -> apply."""
    r = TrustedReview(safety_action='routine_intake', **review_kwargs)
    v = X.receive(CTX, S['eid'], transcript, S['lang'], trusted_review=r)
    if v['action'] != 'extract':
        return v
    turn = v['turn']
    facts, bindings, corrections = build(turn)
    proposal = json.loads(json.dumps(BASE_PROPOSAL))
    proposal.update(turn_id=turn['turn_id'], facts=facts, module_proposals=[])
    if corrections:
        proposal['correction_proposals'] = corrections['proposals']
        r.confirmed_corrections = corrections['confirmed']
    r.approved_indices = tuple(range(len(facts)))
    r.instance_bindings = bindings
    return X.apply(CTX, S['eid'], proposal, trusted_review=r)


def relevance_flags():
    if not S.get('chief_id'):
        return {}
    flags = {p['relevant']: {'value': False, 'evidence_ids': [S['chief_id']]}
             for q in X.m.q.values() for p in q['ask_condition']['all'] if 'relevant' in p}
    flags.pop('temperature_not_measured', None)
    flags.pop('bp_reading_reported', None)
    return flags


def expectation(res):
    """Authored fixture answer for the question the engine just asked."""
    if res.get('action') != 'ask':
        return None
    q = X.m.q[res['question_id']]
    value = SPECIFIC.get(q['id'], 'no' if q['answer_type'] == 'yes_no_unknown' else 'none')
    return {'question_id': q['id'], 'scope_id': res['scope_id'], 'value': value,
            'polarity': 'negative' if value in ('no', 'none') else 'positive'}


def expected_text():
    e = S.get('expect')
    if S['phase'] == 'complaint':
        return (PROXY if S['fixture'] == 'proxy' else COMPLAINT)[S['lang']]['text']
    if e:
        return say(e['value'], S['lang'])
    return None


def after(res):
    """Store result, move phase, compute next scripted answer."""
    out = pub(res)
    S['last'] = out
    a = res['action']
    if a == 'ask':
        S['phase'] = 'asking'
        S['expect'] = expectation(res)
        S['asked'] += 1
        log('sunorx', out['text'], kind='question', question_id=out['question_id'])
    elif a == 'summary_ready':
        S['phase'] = 'summary'
        S['expect'] = None
        log('sunorx', 'Intake complete. Please review your summary before anything is shared.', kind='summary_ready')
    else:
        S['phase'] = 'handover'
        S['expect'] = None
        log('sunorx', out.get('message') or 'This needs a clinician. The demo has stopped routine questions.',
            kind='handover', action=a)
    return state(out)


def state(last=None):
    if S is None:
        return {'open': False}
    return {'open': True, 'fixture': S['fixture'], 'patient_label': S['patient_label'], 'language': S['lang'],
            'phase': S['phase'], 'last': last or S.get('last'), 'expected_answer': expected_text(),
            'can_correct_onset': S['fixture'] == 'gp' and S['phase'] == 'asking' and not S['corrected'],
            'questions_asked': S['asked'], 'log': S['log'][-60:],
            'attachments': [{k: a[k] for k in ('attachment_id', 'label', 'scan_status', 'category')}
                            for a in S['attachments'] if not a['removed']],
            'preview': S.get('preview'), 'shared': bool(PUBLISHED and PUBLISHED['eid'] == S['eid'])}


# ---------- ops ----------
def op_status(_):
    return {'engine': 'ready', 'release': RELEASE['release'], 'phase': RELEASE['phase'],
            'questions': RELEASE['counts']['questions'], 'rules': RELEASE['counts']['total_rules'],
            'mode': 'fictional controlled demo'}


def op_reset(_):
    fresh()
    return {'reset': True}


def op_probe(a):
    text, lang = a['text'], a['lang']
    d = X.receive({}, 'unknown', text, lang)  # no identity, nothing stored
    out = pub(d)
    if not out.get('message'):
        out['message'] = HANDOVER['manual_review'][lang]
    return out


def op_home(a):
    g = X.m.greeting(CTX, simulated_match=True)
    ps = [{**p, 'scripted': PROFILE_NOTES.get(p['patient_id'])} for p in X.m.profiles(CTX)]
    return {'greeting': {'kind': g['kind'], 'name': g['display_name'], 'simulated': True},
            'profiles': ps, 'not_listed_note': 'Father is not shown: this account has no permission for him.',
            'session': state()}


def op_open(a):
    global S
    pid, lang = a['patient_id'], a['lang']
    if pid not in PROFILE_NOTES:
        raise PermissionError('this profile is not scripted in the demo')
    label = next(p['display_label'] for p in X.m.profiles(CTX) if p['patient_id'] == pid)  # raises if not granted
    eid = X.m.open_encounter(CTX, pid, lang)
    S = {'eid': eid, 'patient_id': pid, 'patient_label': label, 'lang': lang, 'fixture': 'gp' if pid == 'demo-p1' else 'proxy',
         'phase': 'complaint', 'expect': None, 'asked': 0, 'corrected': False, 'chief_id': None, 'onset_sid': None,
         'log': [], 'attachments': [], 'preview': None, 'last': None}
    first = {'en': 'What brings you to the doctor today?', 'hi': 'आज आपको क्या तकलीफ़ है?',
             'hinglish': 'Aaj aapko kya takleef hai?'}[lang]
    log('sunorx', first, kind='question', question_id='GP08')
    return state()


def check_speech(text):
    """Screen first. Returns (handled_result | None)."""
    hit = precheck(text)
    if hit['action'] in ESCALATE:
        d = X.receive(CTX, S['eid'], text, S['lang'])  # sticky escalation on the encounter
        log('patient', text, kind='spoken')
        return after(d)
    return None


def unscripted(text):
    log('patient', text, kind='spoken_unscripted')
    msg = HANDOVER['manual_review'][S['lang']]
    log('sunorx', 'Not processed: this demo only accepts the scripted answer. ' + msg, kind='unscripted')
    return state({'action': 'unscripted', 'message': msg, 'clinical_clearance': False,
                  'reason': 'Unscripted answers are not extracted or reviewed in this demo'})


def op_answer(a):
    need_session('complaint', 'asking')
    source, text = a['source'], a.get('text')
    scripted = expected_text()
    if source == 'script':
        text = scripted
    else:
        r = check_speech(text)
        if r:
            return r
    lang = S['lang']
    if S['phase'] == 'complaint':
        spec = (PROXY if S['fixture'] == 'proxy' else COMPLAINT)[lang]
        label = spec['label']
        if loose(text) != loose(spec['text']) or label not in text:
            return unscripted(text)
        log('patient', text, kind=source)

        if S['fixture'] == 'proxy':
            def build(t):
                return [make_fact(t, 'GP08', label, label)], {}, None
        else:
            def build(t):
                return ([make_fact(t, 'GP08', label, label),
                         make_fact(t, 'GP10', '3 days', text, local='a')],
                        {'a': {'kind': 'symptom', 'label': label}}, None)
        res = scripted_turn(text, build, {})
        if res.get('action') == 'ask' and S['fixture'] == 'gp':
            s = X.m.read(CTX, S['eid'])
            S['chief_id'] = next(e['evidence_id'] for e in s['evidence'] if e['field'] == 'chief_complaint')
            S['onset_sid'] = next(e['scope_id'] for e in s['evidence'] if e['field'] == 'onset')
        return after(res)

    e = S['expect']
    if source != 'script':
        n = norm(text)
        if e['value'] in ('no', 'none'):
            ok = n in NO_WORDS
        elif e['value'] == 'yes':
            ok = n in YES_WORDS
        else:
            ok = loose(text) in {loose(say(e['value'], l)) for l in LANGS}
        if not ok:
            return unscripted(text)
    log('patient', text, kind=source)

    def build(t):
        return [make_fact(t, e['question_id'], e['value'], text, sid=e['scope_id'], polarity=e['polarity'])], {}, None
    return after(scripted_turn(text, build, {'relevance': relevance_flags()}))


def op_correct_onset(a):
    need_session('asking')
    if S['fixture'] != 'gp' or S['corrected']:
        raise PermissionError('scripted correction not available')
    source, text = a['source'], a.get('text')
    scripted = CORRECTION[S['lang']]
    if source == 'script':
        text = scripted
    else:
        r = check_speech(text)
        if r:
            return r
        if loose(text) != loose(scripted):
            return unscripted(text)
    log('patient', text, kind=source + '_correction')
    s = X.m.read(CTX, S['eid'])
    old = next(e for e in s['evidence'] if e['field'] == 'onset' and e['scope_id'] == S['onset_sid'])

    def build(t):
        f = make_fact(t, 'GP10', '5 days', text, sid=old['scope_id'], status='correction_proposed')
        return [f], {}, {'proposals': [{'field': 'onset', 'prior_evidence_id': old['evidence_id'],
                                        'evidence': f['evidence'], 'reason': 'explicit correction'}],
                         'confirmed': {0: old['evidence_id']}}
    res = scripted_turn(text, build, {'relevance': relevance_flags()})
    if res.get('action') == 'ask':
        S['corrected'] = True
        log('sunorx', 'Noted: onset changed from 3 days to 5 days. The earlier answer is kept in the record as corrected.',
            kind='note')
    return after(res)


def op_language(a):
    need_session()
    lang = a['lang']
    if S['phase'] in ('complaint', 'asking', 'summary'):
        X.m.switch_language(CTX, S['eid'], lang)
    S['lang'] = lang
    last = S.get('last')
    if S['phase'] == 'asking' and last and last.get('question_id'):
        q = X.m.q[last['question_id']]
        text = q['text'][lang]
        if '{symptom}' in text:
            s = X.m.read(CTX, S['eid'])
            text = text.replace('{symptom}', next(i['label'] for i in s['instances'] if i['scope_id'] == last['scope_id']))
        S['last'] = {**last, 'text': text, 'language': lang}
        log('sunorx', text, kind='question', question_id=last['question_id'])
    elif S['phase'] == 'complaint':
        S['log'][-1]['text'] = {'en': 'What brings you to the doctor today?', 'hi': 'आज आपको क्या तकलीफ़ है?',
                                'hinglish': 'Aaj aapko kya takleef hai?'}[lang]
    return state()


def op_replay(a):
    """Recorded/replayed fixture: play scripted answers until the engine stops asking."""
    need_session('complaint', 'asking')
    for _ in range(int(a.get('max', 80))):
        if S['phase'] not in ('complaint', 'asking'):
            break
        op_answer({'source': 'script'})
    return state()


def op_attach(a):
    need_session('summary')
    f = FIXTURE_FILES[a['file']]
    rec = X.attach(CTX, S['eid'], blob_ref=f['blob_ref'], mime=f['mime'],
                   sha256=hashlib.sha256(f['blob_ref'].encode()).hexdigest(), size_bytes=f['size_bytes'],
                   category=f['category'], reported_date=f['reported_date'], scan_status=f['scan_status'],
                   trusted_upload_consent=True, trusted_subject_confirmed=True)  # from the deliberate click on this patient's screen
    S['attachments'].append({**rec, 'label': f['label'], 'removed': False})
    S['preview'] = None
    return state()


def op_remove_attachment(a):
    need_session('summary')
    att = next((x for x in S['attachments'] if x['attachment_id'] == a['attachment_id'] and not x['removed']), None)
    if not att:
        raise PermissionError('attachment unavailable')
    X.remove_attachment(CTX, S['eid'], att['attachment_id'])
    att['removed'] = True
    if S.get('preview'):
        S['preview']['state'] = 'stale'
    return state()


def summary_items(s):
    active = X._active(s)
    by = lambda field: [e for e in active if e['field'] == field]
    chief = by('chief_complaint')[-1]
    onset = by('onset')[-1]
    label_en = 'fever'
    items = [
        {'field': 'raw_complaint', 'text_en': 'Patient reports %s.' % label_en, 'evidence_ids': [chief['evidence_id']], 'status': 'reported'},
        {'field': 'symptoms', 'text_en': 'Fever; patient says it started %s ago.' % onset['value'], 'evidence_ids': [onset['evidence_id']], 'status': 'reported'},
    ]
    warn = [e for e in active if X.m.q[e['question_id']]['priority'] == 'P0' and e['value'] == 'no']
    if warn:
        qs = '; '.join(X.m.q[e['question_id']]['text']['en'] for e in warn)
        items.append({'field': 'answers', 'text_en': 'Patient answered "no" to these warning-sign questions: ' + qs,
                      'evidence_ids': [e['evidence_id'] for e in warn], 'status': 'reported'})
    if S['corrected']:
        items.append({'field': 'corrections', 'text_en': 'Patient corrected the start of fever from 3 days to 5 days ago.',
                      'evidence_ids': [onset['evidence_id']], 'status': 'reported'})
    items.append({'field': 'intake_status', 'text_en': 'Scripted fictional intake. No clinical assessment has been made.',
                  'evidence_ids': [], 'status': 'app_verified_status'})
    return items


def op_preview(_):
    need_session('summary')
    s = X.m.read(CTX, S['eid'])
    items = summary_items(s)
    ids = [x['attachment_id'] for x in S['attachments'] if not x['removed']]
    # Authored fixture reviewer approves exactly this wording + attachment list for this revision.
    review = TrustedReview(safety_action='routine_intake', reviewed_audience=True,
                           approved_summary_digest=digest({'encounter_id': S['eid'], 'revision': s['revision'],
                                                           'items': items, 'attachment_ids': ids}))
    p = X.preview(CTX, S['eid'], items, ids, trusted_review=review)
    S['preview'] = {'sha256': p['sha256'], 'state': p['state'], 'payload': p['payload']}
    return state()


def op_request_correction(a):
    need_session('summary')
    X.correction(CTX, S['eid'], a['sha256'])
    S['preview']['state'] = 'correction_requested'
    return state()


def op_confirm(a):
    need_session('summary')
    X.confirm(CTX, S['eid'], a['sha256'], trusted_explicit_confirmation=True)  # the patient's deliberate Confirm press
    S['preview']['state'] = 'confirmed'
    log('patient', 'Confirmed summary version ' + a['sha256'][:12], kind='confirm')
    return state()


def op_share(a):
    global PUBLISHED
    need_session('summary')
    d = X.doctor_payload(CTX, S['eid'], a['sha256'], trusted_destination_authorized=True, trusted_share_choice=True)
    PUBLISHED = {'eid': S['eid'], 'payload': d['payload'], 'sha256': d['sha256'], 'patient_label': S['patient_label'],
                 'published_at': datetime.now(timezone.utc).isoformat(), 'delivery_status': d['delivery_status']}
    log('sunorx', 'Shared with the demo doctor screen on this computer only. Nothing was sent anywhere else.', kind='shared')
    return state()


def op_doctor(_):
    if not PUBLISHED:
        return {'published': False}
    current, why = True, None
    try:
        X.doctor_payload(CTX, PUBLISHED['eid'], PUBLISHED['sha256'], trusted_destination_authorized=True,
                         trusted_share_choice=True)
    except (PermissionError, ValueError, KeyError) as e:
        current, why = False, str(e)[:160]
    return {'published': True, 'payload': PUBLISHED['payload'], 'sha256': PUBLISHED['sha256'],
            'hash_matches': digest(PUBLISHED['payload']) == PUBLISHED['sha256'], 'current': current, 'stale_reason': why,
            'patient_label': PUBLISHED['patient_label'], 'published_at': PUBLISHED['published_at'],
            'delivery_status': 'not_sent (local demo doctor view only)'}


def op_session(_):
    return state()


OPS = {'status': op_status, 'reset': op_reset, 'probe': op_probe, 'home': op_home, 'open': op_open,
       'answer': op_answer, 'correct_onset': op_correct_onset, 'language': op_language, 'replay': op_replay,
       'attach': op_attach, 'remove_attachment': op_remove_attachment, 'preview': op_preview,
       'request_correction': op_request_correction, 'confirm': op_confirm, 'share': op_share,
       'doctor': op_doctor, 'session': op_session}


def clean_args(op, a):
    """Allowlist and bound every argument. Anything else is dropped."""
    a = a if isinstance(a, dict) else {}
    out = {}
    if 'text' in a:
        if not isinstance(a['text'], str) or not a['text'].strip() or len(a['text']) > MAX_TEXT:
            raise ValueError('text must be 1-%d characters' % MAX_TEXT)
        out['text'] = a['text'].strip()
    if op in ('probe', 'open', 'language'):
        if a.get('lang') not in LANGS:
            raise ValueError('lang must be en, hi or hinglish')
        out['lang'] = a['lang']
    if op == 'probe' and 'text' not in out:
        raise ValueError('text required')
    if op in ('answer', 'correct_onset'):
        if a.get('source') not in ('script', 'voice', 'typed'):
            raise ValueError('source must be script, voice or typed')
        out['source'] = a['source']
        if out['source'] != 'script' and 'text' not in out:
            raise ValueError('text required')
    if op == 'open':
        if a.get('patient_id') not in ('demo-p1', 'demo-p2', 'demo-p3', 'demo-p4', 'demo-p5'):
            raise ValueError('unknown demo profile')
        out['patient_id'] = a['patient_id']
    if op == 'attach':
        if a.get('file') not in FIXTURE_FILES:
            raise ValueError('unknown fixture file')
        out['file'] = a['file']
    if op == 'remove_attachment':
        if not isinstance(a.get('attachment_id'), str) or not re.fullmatch(r'att-[0-9a-f]{32}', a['attachment_id']):
            raise ValueError('bad attachment id')
        out['attachment_id'] = a['attachment_id']
    if op in ('request_correction', 'confirm', 'share'):
        if not isinstance(a.get('sha256'), str) or not re.fullmatch(r'[0-9a-f]{64}', a['sha256']):
            raise ValueError('bad summary hash')
        out['sha256'] = a['sha256']
    if op == 'replay':
        out['max'] = min(int(a.get('max', 80)), 80) if isinstance(a.get('max', 80), int) else 80
    return out


def handle(line):
    try:
        req = json.loads(line)
        rid = req.get('id')
    except Exception:
        return {'id': None, 'ok': False, 'error': 'bad_request'}
    op = req.get('op')
    if op not in OPS:
        return {'id': rid, 'ok': False, 'error': 'unknown_op'}
    try:
        return {'id': rid, 'ok': True, 'result': OPS[op](clean_args(op, req.get('args')))}
    except (PermissionError, ValueError, KeyError, StopIteration) as e:
        return {'id': rid, 'ok': False, 'error': 'denied', 'reason': (str(e) or type(e).__name__)[:200]}
    except Exception as e:
        # Technical error only; no patient content in logs.
        sys.stderr.write('worker error in op %s: %s\n' % (op, type(e).__name__))
        return {'id': rid, 'ok': False, 'error': 'internal'}


def main():
    fresh()
    sys.stdout.write(json.dumps({'id': 'ready', 'ok': True, 'result': op_status({})}) + '\n')
    sys.stdout.flush()
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        if len(line) > 20000:
            out = {'id': None, 'ok': False, 'error': 'too_large'}
        else:
            out = handle(line)
        sys.stdout.write(json.dumps(out, ensure_ascii=False) + '\n')
        sys.stdout.flush()


if __name__ == '__main__':
    main()
