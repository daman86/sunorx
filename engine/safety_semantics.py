"""Bounded multilingual lexical/semantic warning recognizer for fictional testing only.
No LLM, no clinician validation, no clinical clearance. A match is an escalation
candidate, not a diagnosis or a verified clinical fact. Unknown language or no
match never authorizes routine intake. No cross-turn or cross-subject combining.
"""
import re
import unicodedata

# Concepts are matched within clauses, with original offsets for audit. Do not
# persist these excerpts as patient facts or expose them across patients.
PATTERNS = {
    'chest': r'\bchest (?:pain|pressure|heaviness|tightness|discomfort)\b|\bchest feels (?:tight|heavy|painful)\b|सीने में (?:दर्द|दबाव|जकड़न|भारीपन)|\b(?:seene|sine|chest) (?:mein|me) (?:dard|pressure|dabav|dabaav|tightness|heaviness)\b',
    'severe_breath': r"\b(?:cannot|can['’]?t) get (?:any )?air (?:in|into (?:my|the) lungs)\b|\b(?:cannot|can['’]?t|unable to) breathe\b|\b(?:struggling to breathe|severe (?:current )?(?:breathing (?:trouble|difficulty|problems?)|breathlessness|shortness of breath)|(?:barely|hardly) (?:able to )?breathe|gasping for (?:air|breath))\b|(?:साँस|सांस) (?:नहीं|नही)(?:\s|$)|(?:साँस|सांस) लेने में (?:बहुत|गंभीर) (?:दिक्कत|तकलीफ़|तकलीफ|परेशानी)|\b(?:saans|sans) (?:nahi|nahin|nhi)\b|\b(?:saans|sans) lene (?:mein|me) bahut (?:dikkat|takleef|mushkil)\b",
    'breath': r'\b(?:breathless(?:ness)?|shortness of breath|short of breath|difficulty breathing|breathing trouble)\b|(?:साँस|सांस)(?:\s+भी)? फूल|\b(?:saans|sans)(?: bhi)? phool\w*\b',
    'abdominal_sudden_severe': r'\b(?:sudden(?:ly)? (?:very |extremely )?severe (?:abdominal|belly|stomach|tummy) pain|(?:abdominal|belly|stomach|tummy) pain (?:started|began|became) suddenly (?:and )?(?:very |extremely )?severe|sudden (?:excruciating|unbearable) (?:belly|stomach|abdominal) pain)\b|पेट में अचानक (?:बहुत |बेहद )?(?:तेज़|तेज|भयंकर|असहनीय) दर्द|अचानक (?:बहुत |बेहद )?(?:तेज़|तेज|असहनीय) पेट दर्द|\b(?:pet|pait) (?:mein|me) achanak (?:bahut |bohot )?(?:tez|tej|severe|bahut zyada) dard\b',
    'palpitations': r'\b(?:palpitations?|heart (?:is )?(?:racing|beating fast|pounding|racing fast)|rapid heartbeat|fast heartbeat|racing heart|heartbeat (?:has been |is )?hammering)\b|धड़कन (?:बहुत )?ते[ज़ज]़?|दिल (?:बहुत )?ते[ज़ज]़? धड़क|\b(?:dhadkan|dharkan) (?:bahut )?(?:tez|tej|fast)\b|\bdil (?:bahut )?tez dhadak\w*',
    'persistent': r"\b(?:won['’]?t|will not|doesn['’]?t|does not|isn['’]?t|is not) (?:stop|settle|slow down|stopping|settling)\b|\b(?:not stopping|not settling|without a break|nonstop|non-stop|persistent|keeps racing|keeps pounding|still racing)\b|(?:रुक|थम|थब|कम) नहीं रही|नहीं (?:रुक|थम|थब) रही|लगातार|\b(?:ruk|tham|kam) (?:nahi|nahin|nhi) (?:rahi|raha)\b|\b(?:nahi|nahin|nhi) (?:ruk|tham|kam) (?:rahi|raha)\b|\blagataar\b",
    'one_leg': r'\b(?:one leg|one of my legs|single leg|left leg|right leg|unilateral leg)\b|एक पैर|(?:बाएँ|बाएं|दाएँ|दाएं) पैर|\bek (?:pair|paer|leg)\b',
    'swelling': r'\b(?:swelling|swollen|puffy)\b|सूजन|सूजा|\b(?:sujan|soojan|sujha|soojha)\b',
    'pain': r'\b(?:pain|painful|hurts)\b|दर्द|\bdard\b',
    'icd': r'\b(?:icd|implanted defibrillator|implantable defibrillator)\b|डिफिब्रिलेटर|आईसीडी',
    'repeated_shock': r'\b(?:two|three|four|multiple|repeated|several|[2-9]\d*) (?:electric )?shocks?\b|\b(?:shocks?|shocked me|fired) (?:twice|repeatedly|multiple times|again and again)|\b(?:gone off|going off) over and over\b|(?:दो|तीन|कई|बार बार|बार-बार) (?:झटके|शॉक)|\b(?:do|teen|kai) (?:shock|shocks|jhatke)\b|\b(?:shock|jhatka) (?:baar baar|bar bar)\b',
    'shock': r'\bshocks?\b|झटका|झटके|शॉक|\b(?:jhatka|jhatke)\b',
    'faintness': r'\b(?:feel(?:ing)? faint|felt faint|nearly faint(?:ed)?|about to faint|faintness|lightheaded|fainting|fainted)\b|बेहोशी जैसा|बेहोश|चक्कर|\b(?:behoshi|behosh|chakkar)\b',
    'radiation': r'\b(?:pain|discomfort) (?:spreads?|radiates?|goes?|travels?) (?:to |into )?(?:my |the )?(?:jaw|arm|neck|back)\b|दर्द (?:जबड़े|हाथ|गर्दन) तक|\bdard (?:jaw|jabde|haath) tak\b',
    'fever': r'\bfever\b|बुखार|\bbukhar\b',
    'stiff_neck': r'\b(?:stiff neck|neck stiffness)\b|गर्दन (?:अकड़ी|में अकड़न)|\bgardan (?:akad|akdi)\w*',
    'nonfading_rash': r'\b(?:purple|red) (?:spots|rash).*?\b(?:did not fade|does not fade|won.t fade|nonfading)\b|\brash is purple and did not fade\b',
    'unwell': r'\b(?:very unwell|very ill|fever)\b|बुखार|बहुत बीमार',
    'injury': r'\b(?:after (?:a |the )?(?:fall|injury|accident|blow)|after falling|following (?:a )?fall|major road accident|head injury)\b|गिरने के बाद|चोट के बाद|\bchot ke baad\b',
    'deformed': r'\b(?:bent out of shape|abnormal shape|deformed|visible bone)\b|टेढ़ा|\btedha\b',
    'numb': r'\b(?:numb|numbness|loss of feeling)\b|सुन्न|\bsunn\b',
    'cold_limb': r'\b(?:cold limb|cold foot|cold leg)\b|ठंडा|\bthanda\b',
    'back_pain': r'\b(?:lower back|back) pain\b|पीठ दर्द|कमर दर्द|\bkamar dard\b',
    'urine_retention': r"\b(?:cannot|can['’]?t|unable to) (?:pass urine|urinate|pee)\b|पेशाब नहीं|\bpeshab (?:nahi|nahin)\b",
    'bilateral_leg': r'\b(?:both legs|both feet)\b|दोनों पैर|\bdono pair\b',
    'saddle': r'\b(?:saddle numbness|numbness around (?:my |the )?(?:genitals|groin))\b|गुप्तांगों के आसपास सुन्नपन',
    'neck_pain': r'\bneck pain\b|गर्दन में दर्द',
    'walk_loss': r"\b(?:cannot|can['’]?t|unable to) walk(?: normally)?\b|चल नहीं पा|\bchal (?:nahi|nahin) paa\w*",
    'hip_pain': r'\b(?:severe hip pain|hip pain)\b|कूल्हे में (?:तेज़ |तेज )?दर्द',
    'tinnitus': r'\b(?:ringing|tinnitus)\b|कान में आवाज़',
    'head_trauma': r'\b(?:blow to (?:my |the )?head|head injury)\b|सिर में चोट',
    'vertigo': r'\b(?:spinning|vertigo|room is spinning|sab ghoom raha)\b|चक्कर',
    'sinus': r'\b(?:sinus|blocked nose|nasal congestion)\b|नाक बंद',
    'orbital': r'\b(?:swelling around (?:my |the )?eye|eye swelling)\b|आँख के आसपास नई सूजन|आंख के आसपास सूजन',
    'nosebleed': r'\b(?:nosebleed|nose (?:has been |is )?bleeding)\b|नाक से खून|\bnaak se khoon\b',
    'long_bleed': r'\b(?:continuously for (?:1[6-9]|[2-9]\d) minutes|(?:1[6-9]|[2-9]\d) minutes of bleeding)\b',
    'heavy_bleed': r'\b(?:bleeding heavily|heavy bleeding|uncontrolled bleeding)\b|बहुत ज़्यादा खून|\bbahut (?:zyada|zada) khoon\b',
    'pregnancy': r'\b(?:pregnant|pregnancy|postpartum|after delivery|delivery ke baad)\b|गर्भवती|प्रसव के बाद',
    'fertility': r'\b(?:ivf|embryo transfer|egg retrieval|fertility treatment)\b|आईवीएफ',
    'severe_pain': r'\b(?:sudden severe|severe abdominal pain|severe pelvic pain|excruciating pain)\b|बहुत (?:तेज़|तेज) दर्द|\bbahut (?:tez|tej) dard\b',
    'postpartum_bleed': r'\bdelivery ke baad ek ghante mein pad poora bheeg\w*|\b(?:soaking|soaked) (?:a |one )?pad (?:in|within) (?:an|one) hour\b',
    'feeding_loss': r"\b(?:cannot|can['’]?t|unable to) (?:feed|suck|drink)\b|दूध नहीं पी पा|\bdoodh (?:nahi|nahin) pee paa",
    'chest_indrawing': r'\b(?:chest indrawing|chest (?:is )?pulling in|chest saans lete waqt andar ja raha)\b|साँस लेते समय सीना अंदर',
    'difficult_wake': r'\b(?:difficult to wake|hard to wake|cannot wake|very difficult to wake)\b|जगाना मुश्किल|मुश्किल से प्रतिक्रिया दे रहा',
    'lip_swelling': r'\b(?:lips?|tongue|throat) suddenly (?:swelled|swelling|swollen)\b|होंठ अचानक सूज|\bhonth achanak suj',
    'swallow_loss': r"\b(?:cannot|can['’]?t|unable to) swallow (?:my |own |my own )?saliva\b|लार नहीं निगल|\bsaliva (?:bhi )?(?:(?:nigal (?:nahi|nahin))|(?:(?:nahi|nahin) nigal)) paa\w*",
    'sudden_headache': r'\b(?:sudden severe headache|headache suddenly became extremely painful|sudden excruciating headache)\b|सिर में अचानक (?:बहुत )?(?:तेज़|तेज) दर्द|\bsir (?:mein|me) achanak bahut tez dard\b',
    'black_stool': r'\b(?:black tarry stool|black sticky stool|stool (?:is )?black and tarry|stool kaala,? chipchipa aur tar jaisa)\b|काला चिपचिपा मल',
    'green_vomit': r'\b(?:vomited|vomiting|threw up) (?:dark )?green (?:fluid|liquid|material|vomit)\b|\bgreen vomit\b|हरी उल्टी',
    'confusion': r'\b(?:new confusion|newly confused|suddenly confused)\b|अचानक उलझन',
    'major_trauma': r'\bmajor road accident\b',
    'exertional_faint': r'\bfainted during exercise\b|\bexercise karte hue behosh\b',
}
# Intrinsic negative expressions (cannot breathe, won't stop) are not denials.
COMPILED = {k: re.compile(v, re.I) for k,v in PATTERNS.items()}
# No split at ordinary "and/aur/और": combinations need within-clause evidence.
# Split explicit contrast, sentences and independently named subjects. Quoted
# caregiver/child conflicting claims remain independent safety observations.
BOUNDARY = re.compile(r'[.;!?\n।]+|\b(?:but|however|whereas|while|lekin|magar|parantu)\b|लेकिन|मगर|परंतु|\band\s+(?=(?:my (?:mother|father|wife|husband|child|son|daughter)|the (?:child|patient|caregiver))\s+(?:has|have|is|am|was|were|feels?|reports?|says?))', re.I)
HISTORY = re.compile(r'\b(?:last year|years? ago|months? ago|previously|history of|historical|used to|in the past)\b|पिछले साल|साल पहले|महीने पहले|पहले हुआ था|\b(?:pichle saal|saal pehle|mahine pehle)\b', re.I)
CURRENT = re.compile(r'\b(?:now|right now|currently|today|still|this morning|abhi|aaj|filhaal)\b|अभी|आज|इस समय', re.I)
RECENT = re.compile(r'\b(?:today|this morning|yesterday|last night|hours? ago|aaj|kal)\b|आज|कल|सुबह', re.I)
RESOLVED = re.compile(r'\b(?:gone now|resolved|not now|no longer|went away|ab theek|ab nahi)\b|अब ठीक|अब नहीं|अब दर्द नहीं', re.I)
HYPOTHETICAL = re.compile(r'\b(?:what if|if i were|if someone|hypothetically|for example|imagine|fictional scenario)\b|अगर ऐसा हो|\bagar aisa ho\b', re.I)
# Negation limited to nearby tokens, not global utterance-wide keyword removal.
NEG_BEFORE = re.compile(r'(?:\b(?:no|not|never|denies|denied|without|don.t have|doesn.t have|didn.t have|nahi|nahin|nhi)\b|नहीं|नही|बिना)(?:\s+[\w\u0900-\u097f]+){0,3}\s*$', re.I)
NEG_AFTER = re.compile(r'^\s*(?:(?:is|are|was|were)\s+)?(?:not present|absent|denied|nahi(?:\s+hai)?|nahin(?:\s+hai)?|nhi(?:\s+hai)?|नहीं(?:\s+है)?|नही(?:\s+है)?)(?:\s|[,;.]|$)', re.I)
INTRINSIC = {'severe_breath','persistent','swallow_loss','feeding_loss','urine_retention','walk_loss','nonfading_rash'}
# Combination checks apply only within a clause; subject changes/contrast split.
COMBINATIONS = [
 ('R88', {'palpitations','persistent'}), ('R88', {'palpitations','faintness'}), ('R88', {'palpitations','breath'}),
 ('R88', {'one_leg','swelling','breath'}), ('R88', {'one_leg','swelling','chest'}),
 ('R89', {'icd','repeated_shock'}), ('R89', {'icd','shock','faintness'}),
 ('R88', {'radiation','breath'}), ('R13', {'fever','stiff_neck'}), ('R57', {'nonfading_rash','unwell'}),
 ('R34', {'injury','deformed'}), ('R34', {'injury','numb','cold_limb'}), ('R34', {'back_pain','urine_retention'}),
 ('R34', {'back_pain','bilateral_leg','numb'}), ('R34', {'back_pain','saddle'}), ('R34', {'neck_pain','walk_loss'}),
 ('R34', {'hip_pain','injury','walk_loss'}), ('R41', {'tinnitus','head_trauma'}), ('R41', {'vertigo','walk_loss'}),
 ('R41', {'sinus','orbital'}), ('R41', {'nosebleed','long_bleed'}), ('R41', {'nosebleed','faintness'}),
 ('R48', {'pregnancy','severe_pain','faintness'}), ('R50', {'fertility','severe_pain'}),
]
SINGLES = {'severe_breath':'R13','chest':'R88','abdominal_sudden_severe':'R76','sudden_headache':'R13','black_stool':'R76','swallow_loss':'R13','feeding_loss':'R57','chest_indrawing':'R57','difficult_wake':'R57','lip_swelling':'R82','green_vomit':'R76','confusion':'R88','major_trauma':'R34','heavy_bleed':'R47','postpartum_bleed':'R48','exertional_faint':'R88'}
ACTIONS = ['routine_intake','manual_review','prompt_clinician_review','immediate_in_person_review','emergency']

def subject_clauses(offset, clause):
    # Explicit third-person-to-first-person change. This is a heuristic, not
    # speaker verification. No patient identity is derived or persisted.
    third = re.search(r'\b(?:my (?:mother|father|wife|husband|child|son|daughter)|the (?:child|patient|caregiver))\b',clause,re.I)
    if third:
        pivot = re.search(r'\b(?:and|aur)\s+i\s+(?:am|have|feel|was|had)\b',clause[third.end():],re.I)
        if pivot:
            split=third.end()+pivot.start(); yield offset,clause[:split]; yield offset+split,clause[split:]; return
    yield offset,clause

def clauses(text):
    start=0
    for m in BOUNDARY.finditer(text):
        if text[start:m.start()].strip():yield from subject_clauses(start,text[start:m.start()])
        start=m.end()
    if text[start:].strip():yield from subject_clauses(start,text[start:])

def context(clause,start,end,concept):
    before=clause[max(0,start-64):start]; after=clause[end:end+100]
    # Avoid applying denial of a different symptom across conjunctions.
    before=re.split(r'[,;]|\b(?:and|aur|also|plus|with)\b|और|साथ',before,flags=re.I)[-1]
    if HYPOTHETICAL.search(clause) and not CURRENT.search(clause):return 'hypothetical'
    if NEG_BEFORE.search(before) or NEG_AFTER.search(after):return 'denied'
    # Intrinsic negatives are inside matched phrases, not evidence of denial.
    # Temporal context is deliberately conservative. A current cue defeats an
    # unrelated past cue; resolved recent chest symptoms still escalate.
    local_after=re.split(r'[,;]|\b(?:and|aur|also|plus|with)\b|और|साथ',after,flags=re.I)[0]
    local=before+clause[start:end]+local_after
    if concept=='chest' and re.search(r'\b(?:occurs?|happens?) (?:when walking|on exertion|during activity)\b',clause,re.I) and not CURRENT.search(clause):return 'exertional_pattern'
    if RESOLVED.search(local) or (concept=='chest' and re.match(r'[^;]*?,\s*(?:(?:completely )?gone now|resolved|not now|no longer|ab theek|अब ठीक)',after,re.I)) or (RESOLVED.search(clause) and not CURRENT.search(local)):return 'resolved'
    if HISTORY.search(local) and not CURRENT.search(local):return 'historical'
    if HISTORY.search(clause) and not CURRENT.search(clause):return 'historical'
    return 'possible_current'

def assess(text,legacy_sentinels):
    # Normalize Unicode NFC without lossy transliteration. Offsets refer to the
    # normalized input, and are never used for LLM evidence acceptance.
    text=unicodedata.normalize('NFC',text)
    findings=[]; proposals=[]
    def add(action,rule,reason,concepts):proposals.append({'action':action,'rule':rule,'reason':reason,'concepts':sorted(concepts)})
    prior_clause=None
    for offset,clause in clauses(text):
        active=set(); seen=set(); contexts={}
        for concept,pattern in COMPILED.items():
            for m in pattern.finditer(clause):
                c=context(clause,m.start(),m.end(),concept); seen.add(concept); contexts.setdefault(concept,set()).add(c)
                findings.append({'concept':concept,'start':offset+m.start(),'end':offset+m.end(),'context':c})
                if c=='possible_current':active.add(concept)
        for concept in seen:
            if concept not in SINGLES:continue
            if concept=='feeding_loss' and concept in active and not re.search(r'\b(?:baby|child|infant|newborn|toddler)\b|बच्चा|शिशु|\bbacch?a\b',clause,re.I) and not re.search(r'\b(?:cannot|can.t|unable to) (?:feed|suck)\b',clause,re.I):
                add('prompt_clinician_review','R13','reported inability to drink, age/role not established',{concept})
            elif concept in active:add('emergency',SINGLES[concept],'current warning concept',{concept})
            elif concept=='chest' and ('exertional_pattern' in contexts[concept] or ('resolved' in contexts[concept] and not HISTORY.search(clause))):
                add('immediate_in_person_review','R89','resolved/recent chest warning',{concept})
            else:add('manual_review','R02','warning context not established as current',{concept})
        # A limited first-person continuation across punctuation: rash and illness.
        # Requires explicit my-rash / I-feel linking and no reported third person.
        if prior_clause and 'nonfading_rash' in prior_clause[1] and 'unwell' in active and re.search(r'\bmy rash\b',prior_clause[0],re.I) and re.match(r'\s*i (?:feel|am)\b',clause,re.I) and not HISTORY.search(clause):
            add('emergency','R82','explicit first-person rash and illness continuation',{'nonfading_rash','unwell'})
        if prior_clause and 'chest' in prior_clause[2] and re.match(r'\s*(?:the )?same (?:feeling|chest discomfort|chest pain|chest pressure) (?:has )?(?:returned|come back) (?:now|today)\b',clause,re.I) and re.search(r'\bi (?:had|experienced) chest (?:pain|pressure|discomfort)\b',prior_clause[0],re.I):
            add('emergency','R89','explicit recurrence of reported chest symptom',{'chest'})
        if prior_clause and 'palpitations' in prior_clause[1] and 'persistent' in active and re.match(r'\s*(?:it|they)\s+(?:won.t|will not|isn.t|is not|don.t|do not)\b',clause,re.I):
            add('emergency','R88','explicit continuation of persistent palpitations',{'palpitations','persistent'})
        prior_clause=(clause,active.copy(),seen.copy())
        for rule,required in COMBINATIONS:
            if required<=active:add('emergency',rule,'co-occurring warning concepts in clause',required)
            elif required<=seen:add('manual_review','R02','combination context unresolved',required)
        if re.search(r'\b(?:severe )?throat swelling\b',clause,re.I) and not HYPOTHETICAL.search(clause) and not HISTORY.search(clause) and not re.search(r'\bno throat swelling\b',clause,re.I):
            add('immediate_in_person_review','R41','reported throat swelling, clinical assessment required',{'throat_swelling'})
        # Existing narrow rules retained; local contextual handling, rather
        # than allowing one historical statement to erase a later warning.
        for action,rule,pattern in legacy_sentinels:
            for m in re.finditer(pattern,clause,re.I):
                # Existing intrinsic inability-to-breathe or swallow patterns
                # are already covered above; preserve intrinsic semantics.
                key='severe_breath' if COMPILED['severe_breath'].search(m.group()) else 'swallow_loss' if COMPILED['swallow_loss'].search(m.group()) else 'chest' if COMPILED['chest'].search(m.group()) else 'legacy'
                c=context(clause,m.start(),m.end(),key)
                if c=='possible_current':add(action,rule,'legacy warning match',{'legacy'})
                elif rule=='R88' and COMPILED['chest'].search(m.group()) and c in {'resolved','exertional_pattern'} and not HISTORY.search(clause):add('immediate_in_person_review','R89','resolved chest warning',{'chest'})
                else:add('manual_review','R02','legacy warning context unresolved',{'legacy'})
    if not proposals:return {'action':'routine_intake','rules':[],'reason':'No configured warning recognized; independent clinical screen still required','findings':findings,'matches':[],'clinical_clearance':False}
    strongest=max(proposals,key=lambda p:ACTIONS.index(p['action']))['action']
    selected=[p for p in proposals if p['action']==strongest]
    return {'action':strongest,'rules':sorted({p['rule'] for p in selected}),'reason':'Contextual warning recognition: '+', '.join(sorted({p['reason'] for p in selected})),'findings':findings,'matches':selected,'clinical_clearance':False}
