// SunoRx web app: patient intake, doctor dashboard and aftercare, voice-first in Hindi and English.
// Voice uses the browser's speech recognition and speech synthesis (see voice.js).
// AI features use Claude through the server when ANTHROPIC_API_KEY is set; otherwise built-in rules.
// Clinic records are fictional and shared through the server, so the doctor view can run on another device.
(() => {
"use strict";

/* ---------- Icons ---------- */
const IC = {
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" stroke="none"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3.5"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h4l5 4v-13l-5 4H4z" fill="currentColor" stroke="none"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9.5v5h4l5 4v-13l-5 4H4z" fill="currentColor" stroke="none"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  noon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="14" r="4" fill="currentColor"/><path d="M12 4v3M4 14h2M18 14h2M6.3 8.3l1.4 1.4M17.7 8.3l-1.4 1.4M3 20h18"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor"/></svg>',
  pill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2.8" y="8" width="18.4" height="8" rx="4" transform="rotate(-40 12 12)" /><path d="M9.2 8.6l6.2 7.2" /></svg>'
};

/* ---------- Copy ---------- */
const SPEC = {
  gp: { hi: "सामान्य डॉक्टर", rom: "samanya doctor", en: "a general physician", label: "General physician", doctor: "Dr. Anjali Sharma",
    focus: "main symptoms, when they started, how severe, fever, medicines already taken" },
  cardiology: { hi: "दिल के डॉक्टर", rom: "dil ke doctor", en: "a cardiologist", label: "Cardiology", doctor: "Dr. Vikram Mehta",
    focus: "chest discomfort, breathlessness, palpitations, swelling of the feet, when it started, past heart conditions" },
  orthopaedics: { hi: "हड्डी के डॉक्टर", rom: "haddi ke doctor", en: "an orthopaedic doctor", label: "Orthopaedics", doctor: "Dr. Harpreet Gill",
    focus: "exact pain location, any injury or fall, mobility and what makes it worse, swelling, when it started" },
  paediatrics: { hi: "बच्चों के डॉक्टर", rom: "bachchon ke doctor", en: "a paediatrician", label: "Paediatrics", doctor: "Dr. Kavita Rao",
    focus: "the child's symptoms, when they started, fever, eating and drinking, vaccination history" }
};
const TIMES = {
  morning: { hi: "सुबह", rom: "subah", en: "morning", icon: "sun", label: "Morning" },
  afternoon: { hi: "दोपहर", rom: "dopahar", en: "afternoon", icon: "noon", label: "Afternoon" },
  night: { hi: "रात", rom: "raat", en: "night", icon: "moon", label: "Night" }
};
const L = {
  consent: { hi: "नमस्ते, मैं SunoRx हूँ। शुरू करने से पहले: आपकी बातें सिर्फ़ आपके चुने हुए डॉक्टर के साथ शेयर होंगी। क्या आप सहमत हैं?", rom: "Namaste, main SunoRx hoon. Shuru karne se pehle: aapki baatein sirf aapke chune hue doctor ke saath share hongi. Kya aap sahmat hain?", en: "Hello, I'm SunoRx. Before we start: what you tell me is shared only with the doctor you choose. Do you agree?" },
  consentNo: { hi: "ठीक है। आपकी सहमति के बिना मैं कुछ भी सेव नहीं करूँगा। जब चाहें, फिर से शुरू कीजिए।", rom: "Theek hai. Aapki sahmati ke bina main kuch bhi save nahin karunga. Jab chahein, phir se shuru kijiye.", en: "Okay. I won't save anything without your consent. Start again whenever you like." },
  knowDoctor: { hi: "धन्यवाद। क्या आपको पता है कि किस डॉक्टर को दिखाना है? पता नहीं हो तो “पता नहीं” बोलिए।", rom: "Dhanyavaad. Kya aapko pata hai ki kis doctor ko dikhana hai? Pata nahin ho to “pata nahin” boliye.", en: "Thank you. Do you know which doctor you want to see? If not, say “not sure”." },
  describe: { hi: "कोई बात नहीं। अपनी तकलीफ़ बताइए, मैं सही डॉक्टर सुझाऊँगा।", rom: "Koi baat nahin. Apni takleef bataiye, main sahi doctor sujhaunga.", en: "No problem. Tell me what's troubling you and I'll suggest the right doctor." },
  suggest: s => ({ hi: `इसके लिए ${SPEC[s].hi} ठीक रहेंगे। यह इलाज नहीं, बस सही डॉक्टर का सुझाव है। क्या मैं इन्हें चुन लूँ?`, rom: `Iske liye ${SPEC[s].rom} theek rahenge. Yeh ilaaj nahin, bas sahi doctor ka sujhaav hai. Kya main inhe chun loon?`, en: `For this, ${SPEC[s].en} would be right. This isn't a diagnosis, just the right doctor to see. Shall I choose them?` }),
  pickSpec: { hi: "ठीक है। आप किस डॉक्टर से मिलना चाहते हैं?", rom: "Theek hai. Aap kis doctor se milna chahte hain?", en: "Okay. Which doctor would you like to see?" },
  returning: s => ({ hi: `${SPEC[s].doctor} चुन लिए। क्या आप पहले भी SunoRx पर आए हैं?`, rom: `${SPEC[s].doctor} chun liye. Kya aap pehle bhi SunoRx par aaye hain?`, en: `I've chosen ${SPEC[s].doctor}. Have you used SunoRx before?` }),
  findRecord: { hi: "आपका रिकॉर्ड ढूँढने के लिए अपना पूरा नाम बताइए।", rom: "Aapka record dhoondhne ke liye apna poora naam bataiye.", en: "Tell me your full name so I can find your record." },
  notFound: { hi: "यह नाम नहीं मिला। मैं आपको नए मरीज़ की तरह जोड़ता हूँ।", rom: "Yeh naam nahin mila. Main aapko naye mareez ki tarah jodta hoon.", en: "I couldn't find that name. I'll add you as a new patient." },
  childIntro: { hi: "मैं बच्चे के बारे में पूछूँगा। आप बच्चे की तरफ़ से जवाब दीजिए।", rom: "Main bachche ke baare mein poochhunga. Aap bachche ki taraf se jawab dijiye.", en: "I'll ask about the child. Please answer on the child's behalf." },
  mainProblem: { hi: "अब बताइए, क्या तकलीफ़ है?", rom: "Ab bataiye, kya takleef hai?", en: "Now tell me, what's the problem?" },
  safety: { hi: "एक ज़रूरी सवाल। क्या सीने में दर्द, साँस लेने में दिक्कत, या बेहोशी जैसा कुछ है?", rom: "Ek zaroori sawaal. Kya seene mein dard, saans lene mein dikkat, ya behoshi jaisa kuch hai?", en: "An important question. Is there any chest pain, trouble breathing, or fainting?" },
  emergency: { hi: "यह ज़रूरी लग रहा है। तुरंत 108 पर कॉल करें या नज़दीकी अस्पताल जाएँ। मैंने डॉक्टर को भी बता दिया है।", rom: "Yeh zaroori lag raha hai. Turant 108 par call karein ya nazdeeki hospital jaayein. Maine doctor ko bhi bata diya hai.", en: "This sounds urgent. Call 108 now or go to the nearest hospital. I've also alerted the doctor." },
  reports: { hi: "क्या आपके पास कोई रिपोर्ट है, जैसे खून की जाँच? है तो उसकी फ़ोटो भेजिए।", rom: "Kya aapke paas koi report hai, jaise khoon ki jaanch? Hai to uski photo bhejiye.", en: "Do you have any report, like a blood test? If so, send a photo of it." },
  reportTap: { hi: "फ़ोटो भेजने के लिए नीचे “फ़ोटो भेजें” दबाइए।", rom: "Photo bhejne ke liye neeche “Photo bhejein” dabaiye.", en: "Tap “Send photo” below to add it." },
  reportGot: { hi: "रिपोर्ट मिल गई। मैं इसे डॉक्टर के लिए पढ़ रहा हूँ।", rom: "Report mil gayi. Main ise doctor ke liye padh raha hoon.", en: "Got your report. I'm reading it for the doctor." },
  confirm: rb => ({ hi: `${rb.hi} क्या यह सही है?`, rom: `${rb.rom} Kya yeh sahi hai?`, en: `${rb.en} Is that right?` }),
  whatWrong: { hi: "कौन सी बात गलत है? बस वही बताइए।", rom: "Kaun si baat galat hai? Bas wahi bataiye.", en: "Which part is wrong? Just tell me that part." },
  sent: d => ({ hi: `धन्यवाद। आपकी जानकारी ${d} तक पहुँच गई है।`, rom: `Dhanyavaad. Aapki jaankari ${d} tak pahunch gayi hai.`, en: `Thank you. Your details have reached ${d}.` }),
  notUnderstood: { hi: "माफ़ कीजिए, समझ नहीं आया। फिर से बोलेंगे?", rom: "Maaf kijiye, samajh nahin aaya. Phir se bolenge?", en: "Sorry, I didn't catch that. Could you say it again?" },
  yesNoAgain: { hi: "माफ़ कीजिए, बस “हाँ” या “नहीं” बोलिए।", rom: "Maaf kijiye, bas “haan” ya “nahin” boliye.", en: "Sorry, please just say “yes” or “no”." },
  areYouThere: { hi: "क्या आप वहाँ हैं? जवाब देने के लिए माइक दबाइए।", rom: "Kya aap wahaan hain? Jawab dene ke liye mic dabaiye.", en: "Are you there? Tap the mic to answer." },
  ack: a => ({ hi: `ठीक है, ${a}।`, rom: `Theek hai, ${a}.`, en: `Got it: ${a}.` }),
  taken: { hi: "ठीक है, नोट कर लिया।", rom: "Theek hai, note kar liya.", en: "Okay, noted." },
  missed1: { hi: "कोई बात नहीं। मैं 30 मिनट बाद फिर याद दिलाऊँगा।", rom: "Koi baat nahin. Main 30 minute baad phir yaad dilaaunga.", en: "That's okay. I'll remind you again in 30 minutes." },
  missed2: { hi: "मैंने आपके परिवार को बता दिया है ताकि वे मदद कर सकें।", rom: "Maine aapke parivaar ko bata diya hai taaki ve madad kar sakein.", en: "I've let your family know so they can help." },
  testDone: { hi: "बढ़िया। रिपोर्ट आने पर उसकी फ़ोटो अगली बार भेज दीजिए।", rom: "Badhiya. Report aane par uski photo agli baar bhej dijiye.", en: "Great. When the report comes, send a photo of it next time." },
  testLater: { hi: "ठीक है। कल फिर याद दिलाऊँगा।", rom: "Theek hai. Kal phir yaad dilaaunga.", en: "Okay. I'll remind you again tomorrow." },
  checkin: { hi: "अब आप कैसा महसूस कर रहे हैं?", rom: "Ab aap kaisa mehsoos kar rahe hain?", en: "How are you feeling now?" },
  checkinThanks: { hi: "धन्यवाद। मैंने डॉक्टर को बता दिया है।", rom: "Dhanyavaad. Maine doctor ko bata diya hai.", en: "Thank you. I've told the doctor." },
  forward: { hi: "यह मैं नहीं बता सकता। मैं आपका सवाल डॉक्टर को भेज देता हूँ।", rom: "Yeh main nahin bata sakta. Main aapka sawaal doctor ko bhej deta hoon.", en: "I can't answer that. I'll send your question to the doctor." },
  afterHello: n => ({ hi: `नमस्ते ${n}। आपकी दवाइयाँ सुनने के लिए “मेरी दवाई सुनाओ” बोलिए, या कुछ भी पूछिए।`, rom: `Namaste ${n}. Apni dawaiyaan sunne ke liye “Meri dawai sunao” boliye, ya kuch bhi poochhiye.`, en: `Hello ${n}. Say “Play my medicines” to hear them, or ask me anything.` })
};
const YES = { hi: "हाँ", en: "Yes" }, NO = { hi: "नहीं", en: "No" };

const PROFILE_Q = [
  { key: "name", label: "Name", hi: "आपका पूरा नाम क्या है?", rom: "Aapka poora naam kya hai?", en: "What is your full name?" },
  { key: "age", label: "Age", hi: "आपकी उम्र कितनी है?", rom: "Aapki umar kitni hai?", en: "How old are you?" },
  { key: "heightWeight", label: "Height and weight", hi: "आपकी लंबाई और वज़न कितना है? पता न हो तो “पता नहीं” बोलिए।", rom: "Aapki lambai aur vazan kitna hai? Pata na ho to “pata nahin” boliye.", en: "What are your height and weight? Say “don't know” if you're not sure." },
  { key: "conditions", label: "Medical conditions", hi: "क्या आपको कोई पुरानी बीमारी है, जैसे BP, शुगर या थायरॉइड?", rom: "Kya aapko koi purani bimaari hai, jaise BP, sugar ya thyroid?", en: "Do you have any long-term condition, like BP, sugar or thyroid?" },
  { key: "medicines", label: "Current medicines", hi: "आप रोज़ कौन सी दवाइयाँ लेते हैं?", rom: "Aap roz kaun si dawaiyaan lete hain?", en: "Which medicines do you take every day?" },
  { key: "allergies", label: "Allergies", hi: "क्या किसी दवाई से एलर्जी है?", rom: "Kya kisi dawai se allergy hai?", en: "Are you allergic to any medicine?" },
  { key: "readings", label: "BP / sugar readings", hi: "क्या आपके पास हाल की BP या शुगर की रीडिंग है? है तो बताइए।", rom: "Kya aapke paas haal ki BP ya sugar ki reading hai? Hai to bataiye.", en: "Do you have a recent BP or sugar reading? If so, tell me." }
];
const CHILD_Q = [
  { key: "name", label: "Child's name", hi: "बच्चे का नाम क्या है?", rom: "Bachche ka naam kya hai?", en: "What is the child's name?" },
  { key: "age", label: "Age", hi: "बच्चे की उम्र कितनी है?", rom: "Bachche ki umar kitni hai?", en: "How old is the child?" },
  { key: "heightWeight", label: "Height and weight", hi: "बच्चे की लंबाई और वज़न कितना है? पता न हो तो “पता नहीं” बोलिए।", rom: "Bachche ki lambai aur vazan kitna hai? Pata na ho to “pata nahin” boliye.", en: "What are the child's height and weight? Say “don't know” if you're not sure." },
  { key: "conditions", label: "Medical conditions", hi: "क्या बच्चे को कोई पुरानी बीमारी है?", rom: "Kya bachche ko koi purani bimaari hai?", en: "Does the child have any long-term condition?" },
  { key: "medicines", label: "Current medicines", hi: "क्या बच्चा अभी कोई दवाई ले रहा है?", rom: "Kya bachcha abhi koi dawai le raha hai?", en: "Is the child taking any medicine now?" },
  { key: "allergies", label: "Allergies", hi: "क्या बच्चे को किसी दवाई से एलर्जी है?", rom: "Kya bachche ko kisi dawai se allergy hai?", en: "Is the child allergic to any medicine?" }
];
const ONSET_Q = { key: "onset", label: "Since when", hi: "यह कब से हो रहा है?", rom: "Yeh kab se ho raha hai?", en: "Since when has this been happening?" };
const SEVERITY_Q = { key: "severity", label: "Severity (1–10)", hi: "एक से दस में, तकलीफ़ कितनी है?", rom: "Ek se das mein, takleef kitni hai?", en: "On a scale of one to ten, how bad is it?" };
/* Built-in backup lists, used only when Claude is unavailable */
const SPEC_Q = {
  gp: [ONSET_Q, SEVERITY_Q,
    { key: "fever", label: "Fever", hi: "क्या बुखार है?", rom: "Kya bukhar hai?", en: "Do you have a fever?" },
    { key: "tookMeds", label: "Medicine taken for this", hi: "क्या इसके लिए आपने कोई दवाई ली है?", rom: "Kya iske liye aapne koi dawai li hai?", en: "Have you taken any medicine for this?" }],
  cardiology: [ONSET_Q,
    { key: "chest", label: "Chest heaviness", hi: "क्या सीने में भारीपन या दबाव लगता है?", rom: "Kya seene mein bhaaripan ya dabaav lagta hai?", en: "Do you feel heaviness or pressure in your chest?" },
    { key: "breath", label: "Breathless on walking", hi: "क्या चलने पर साँस फूलती है?", rom: "Kya chalne par saans phoolti hai?", en: "Do you get breathless when you walk?" },
    { key: "heartHistory", label: "Past heart problems", hi: "क्या पहले कभी दिल की कोई बीमारी रही है?", rom: "Kya pehle kabhi dil ki koi bimaari rahi hai?", en: "Have you had any heart problem before?" }],
  orthopaedics: [ONSET_Q,
    { key: "where", label: "Where it hurts", hi: "दर्द ठीक कहाँ है?", rom: "Dard theek kahaan hai?", en: "Where exactly is the pain?" },
    { key: "injury", label: "Injury", hi: "क्या कोई चोट लगी थी?", rom: "Kya koi chot lagi thi?", en: "Did you have an injury?" },
    { key: "movement", label: "Mobility", hi: "क्या हिलाने या चलने पर दर्द बढ़ता है?", rom: "Kya hilaane ya chalne par dard badhta hai?", en: "Does the pain get worse when you move or walk?" }],
  paediatrics: [ONSET_Q,
    { key: "fever", label: "Fever", hi: "क्या बुखार है? है तो कितना?", rom: "Kya bukhar hai? Hai to kitna?", en: "Is there a fever? How high?" },
    { key: "eating", label: "Eating and drinking", hi: "क्या बच्चा ठीक से खा-पी रहा है?", rom: "Kya bachcha theek se kha-pee raha hai?", en: "Is the child eating and drinking normally?" },
    { key: "vaccines", label: "Vaccinations", hi: "क्या बच्चे के सारे टीके लगे हैं?", rom: "Kya bachche ke saare teeke lage hain?", en: "Are all of the child's vaccinations done?" }]
};
const MAX_ADAPTIVE = 5;
const TRY_COMPLAINT = [
  "मुझे तीन दिन से बुखार और सिर दर्द है",
  "Mere ghutne mein do hafte se dard hai",
  "Mere bete ko kal se khansi aur bukhar hai"
];
const TRY_RX = "Viral fever. CBC test. Paracetamol 500 mg, twice a day after meals, five days. Drink plenty of fluids and rest. Follow up after one week.";

/* ---------- State (fictional data, kept only in this browser) ---------- */
const KEY = "sunorx-demo-v2";
const nowISO = () => new Date().toISOString();
const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString();
function seedState() {
  return {
    lang: "hi",
    briefs: [
      { id: "b-aslam", example: true, status: "waiting", createdAt: ago(25), specialty: "cardiology", returning: false, redFlag: true, consentAt: ago(27),
        profile: { name: "Mohammed Aslam", age: "57", heightWeight: "170 cm, 74 kg", conditions: "High BP for 6 years", medicines: "Amlodipine 5 mg", allergies: "None", readings: "BP 148/92 at home" },
        brief: { complaint: "Chest heaviness when climbing stairs", onset: "About one week", severity: "5/10", history: "High BP for 6 years", conditions: "Hypertension", daily_medicines: "Amlodipine 5 mg", allergies: "None", vitals: "BP 148/92 (home reading)", height_weight: "170 cm, 74 kg", investigations: "None provided", previous_follow_up_issues: "", changes_since_last_visit: "", other_answers: "Breathless after one flight of stairs; no past heart problems", warning_signs: ["Chest heaviness on exertion"] },
        answers: [], reports: [], transcript: [] },
      { id: "b-sunita", example: true, status: "prescribed", createdAt: ago(60 * 24 * 9), specialty: "orthopaedics", returning: false, redFlag: false, consentAt: ago(60 * 24 * 9 + 2),
        profile: { name: "Sunita Verma", age: "48", heightWeight: "158 cm, 66 kg", conditions: "None", medicines: "None", allergies: "None", readings: "Not available" },
        brief: { complaint: "Right knee pain", onset: "Two weeks", severity: "6/10", history: "No injury; mild swelling", conditions: "None", daily_medicines: "None", allergies: "None", vitals: "Not mentioned", height_weight: "158 cm, 66 kg", investigations: "None provided", previous_follow_up_issues: "", changes_since_last_visit: "", other_answers: "Worse on stairs", warning_signs: [] },
        answers: [], reports: [], transcript: [] }
    ],
    plans: {
      "b-sunita": { doctor: "Dr. Harpreet Gill", confirmedAt: ago(60 * 24 * 9 - 30), example: true,
        rx: { findings: "Early knee osteoarthritis suspected", advice: "Avoid stairs where possible. Gentle knee exercises daily.", tests: ["Knee X-ray"], follow_up_days: 14,
          medicines: [
            { name: "Etoricoxib", strength: "60 mg", dose: "1 tablet", frequency: "once a day", times: ["night"], timing: "after food", duration_days: 5, uncertain: false, alternatives: [] },
            { name: "Calcium + Vitamin D3", strength: "", dose: "1 tablet", frequency: "once a day", times: ["morning"], timing: "after food", duration_days: 30, uncertain: false, alternatives: [] }
          ] },
        adviceT: { hi: "जहाँ हो सके सीढ़ियों से बचें। रोज़ घुटने की हल्की कसरत करें।", rom: "Jahaan ho sake seedhiyon se bachein. Roz ghutne ki halki kasrat karein." } }
    },
    log: [
      { briefId: "b-sunita", at: ago(60 * 24 * 7), kind: "dose", self: true, status: "taken", text: "Took Etoricoxib 60 mg (night)" },
      { briefId: "b-sunita", at: ago(60 * 24 * 6), kind: "dose", self: true, status: "missed", text: "Missed Etoricoxib 60 mg (night)" },
      { briefId: "b-sunita", at: ago(60 * 24 * 4), kind: "test", self: true, status: "pending", text: "Knee X-ray not done yet" },
      { briefId: "b-sunita", at: ago(60 * 24 * 2), kind: "checkin", self: true, text: "Check-in: “Dard thoda kam hai, par seedhi chadhne mein abhi bhi hota hai”" }
    ],
    remPtr: {}, tests: {}
  };
}
let S = seedState();
try { const l = localStorage.getItem(KEY + "-lang"); if (l === "hi" || l === "en") S.lang = l; } catch {}

/* Shared state lives on the server so a phone (patient) and a laptop (doctor) see the same clinic. */
const sync = { version: -1, pending: false, timer: null, online: true };
function sharedPart(state) { const { lang, ...rest } = state; return rest; }
function save() {
  try { localStorage.setItem(KEY + "-lang", S.lang); } catch {}
  sync.pending = true;
  clearTimeout(sync.timer);
  sync.timer = setTimeout(pushState, 300);
}
async function pushState() {
  try {
    const res = await fetch("api/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: sharedPart(S) }) });
    const j = await res.json();
    sync.version = j.version; sync.online = true;
  } catch { sync.online = false; }
  sync.pending = false;
  renderCaps();
}
function applyShared(data) {
  if (!data || !Array.isArray(data.briefs)) return false;
  S.briefs = data.briefs; S.plans = data.plans || {}; S.log = data.log || [];
  S.tests = data.tests || {}; S.remPtr = data.remPtr || {};
  return true;
}
async function pullState(initial) {
  if (sync.pending) return;
  try {
    const res = await fetch("api/state", { cache: "no-store" });
    const j = await res.json();
    sync.online = true;
    if (!j.data) { if (initial) await pushState(); else if (j.version !== sync.version) { const lang = S.lang; S = seedState(); S.lang = lang; await pushState(); onRemoteChange(); } return; }
    if (j.version === sync.version) return;
    sync.version = j.version;
    if (applyShared(j.data) && !initial) onRemoteChange();
  } catch { if (sync.online) { sync.online = false; renderCaps(); } }
}
function onRemoteChange() {
  renderQueueBadge();
  if (ui.tab === "doctor") {
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#briefPane");
    const drafting = ui.selected && docState[ui.selected] && docState[ui.selected].rx;
    if (typing || drafting) renderQueue(); else renderDoctor();
  }
  if (ui.tab === "after") { renderPlanSelect(); renderPlan(); }
}

const ui = { tab: "patient", selected: null, soundOn: true };

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtTime = iso => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const fmtDate = iso => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const fmtWhen = iso => { const d = new Date(iso); const today = new Date().toDateString() === d.toDateString(); return (today ? "" : fmtDate(iso) + ", ") + fmtTime(iso); };
const pick = (line) => typeof line === "string" ? line : (S.lang === "hi" ? line.hi : line.en);
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3800); }
const isNo = t => /(नहीं|नही|ना\b|\bnahi|\bnahin|\bnahee|\bno\b|\bnope|गलत|galat|wrong|पता नहीं|pata nahi|not sure)/i.test(t);
const isYesWord = t => /(हाँ|हां|हा\b|जी|सही|ठीक|\bhaan?\b|\bha\b|\bji\b|\byes|\byeah|\byep|\bsahi|\btheek|\bok|\bokay|\bsure\b|\bagree|सहमत|sahmat|\bchun lo)/i.test(t);
const yesNo = t => isNo(t) ? false : isYesWord(t) ? true : null;
const planFor = id => S.plans[id];
const dateAfter = (iso, days) => new Date(new Date(iso).getTime() + days * 86400000);

/* ---------- Capabilities ---------- */
const caps = { dict: null, tts: null, sample: null, ttsLangs: undefined, ready: false, ttsBlocked: false, noLang: {}, images: false };
let dictTarget = null, silenceTimer = null, endTimer = null, heardSomething = false;

async function initCaps() {
  caps.dict = window.SunoVoice ? SunoVoice.dictation() : null;
  caps.tts = null; // spoken replies use the browser's speechSynthesis
  try { const r = await SunoVoice.ai(); caps.sample = r.client; caps.aiMessage = r.message; } catch { caps.sample = null; }
  caps.images = !!caps.sample;
  if (caps.dict) {
    caps.dict.onPartial(({ text }) => { if (!dictTarget) return; dictTarget.live.textContent = text; if (text) { heardSomething = true; clearTimeout(silenceTimer); clearTimeout(endTimer); } });
    caps.dict.onFinal(({ text }) => {
      if (!dictTarget) return;
      const inp = dictTarget.input;
      inp.value = (inp.value + text).replace(/^\s+/, "");
      dictTarget.live.textContent = "";
      heardSomething = true; clearTimeout(silenceTimer); clearTimeout(endTimer);
      endTimer = setTimeout(() => caps.dict.stop().catch(() => {}), 1800);
    });
    caps.dict.onState(({ state, reason }) => {
      document.querySelectorAll(".mic").forEach(m => { const on = dictTarget && m === dictTarget.mic && state !== "idle"; m.classList.toggle("listening", on); m.innerHTML = on ? IC.stop : IC.mic; m.setAttribute("aria-label", on ? "Stop listening" : "Speak"); });
      if (state === "listening") { heardSomething = false; clearTimeout(silenceTimer); silenceTimer = setTimeout(() => { if (!heardSomething) caps.dict.stop().catch(() => {}); }, 8000); }
      if (state === "idle") {
        clearTimeout(silenceTimer); clearTimeout(endTimer);
        const tgt = dictTarget; if (!tgt) return;
        tgt.live.textContent = "";
        if (reason === "not_granted") toast("Microphone is off for this page. You can type instead.");
        else if (reason === "unavailable") toast("Voice input isn't available here. You can type instead.");
        else if (reason === "upstream_error") toast("The microphone stopped unexpectedly. Try again or type.");
        if (tgt.input.value.trim()) tgt.submit();
        else if (!heardSomething && (reason === "stopped" || reason === "viewer_stopped")) tgt.onSilence && tgt.onSilence();
      }
    });
  }
  caps.ready = true;
  renderCaps();
}
function renderCaps() {
  const el = $("#capStatus");
  if (!caps.ready) { el.innerHTML = "<span>Connecting voice…</span>"; return; }
  const micOk = caps.dict && window.isSecureContext;
  el.innerHTML = [
    micOk ? '<span class="on">Voice input: on</span>' : caps.dict ? '<span class="off">Voice input needs https or localhost: type or tap answers</span>' : '<span class="off">Voice input needs Chrome or Edge: type or tap answers</span>',
    "speechSynthesis" in window ? '<span class="on">Spoken replies: on</span>' : '<span class="off">Spoken replies unavailable</span>',
    caps.sample ? '<span class="on">AI: Claude connected</span>' : `<span class="off">AI: ${esc(/reach/i.test(caps.aiMessage || "") ? "server not reachable" : "key not set")}, using built-in rules</span>`,
    sync.online ? '<span class="on">Clinic records: shared</span>' : '<span class="off">Clinic records: offline, saving on this device</span>'
  ].join("");
}

function speak(line, forceLang) {
  if (!ui.soundOn) return;
  const lang = forceLang || (typeof line === "string" ? "en" : S.lang);
  const text = typeof line === "string" ? line : (lang === "hi" ? line.hi : line.en);
  if (!text) return;
  if (caps.tts && !caps.ttsBlocked) {
    const opts = { rate: 0.9 };
    if (!caps.ttsLangs || caps.ttsLangs.includes(lang)) opts.language = lang;
    caps.tts.speak(text.slice(0, 1990), opts).catch(e => { if (e && (e.code === "not_granted" || e.code === "unavailable")) { caps.ttsBlocked = true; renderCaps(); } });
  } else if (!caps.tts && "speechSynthesis" in window) {
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang === "hi" ? "hi-IN" : "en-IN"; const v = SunoVoice.pickVoice(lang); if (v) u.voice = v; u.rate = 0.9; speechSynthesis.speak(u); } catch {}
  }
}
function stopSpeaking() { try { caps.tts && caps.tts.stop().catch(() => {}); } catch {} try { window.speechSynthesis && speechSynthesis.cancel(); } catch {} }

function startDictation(target) {
  if (!caps.dict) { target.input.focus(); toast("Voice input needs Chrome or Edge. Type your answer instead."); return; }
  if (!window.isSecureContext) { target.input.focus(); toast("The microphone only works on https or localhost. Type your answer instead."); return; }
  if (caps.dict.active()) { caps.dict.stop().catch(() => {}); return; }
  dictTarget = target;
  target.input.value = "";
  const lang = target.lang();
  const opts = lang && !caps.noLang[lang] ? { language: lang } : undefined;
  caps.dict.start(opts).catch(e => {
    if (!e) return;
    if (e.code === "unavailable" && opts) { caps.noLang[lang] = true; toast("That language isn't offered for voice here. Tap the mic again to use automatic language."); }
    else if (e.code === "not_granted") toast("Microphone is off for this page. You can type instead.");
    else if (e.code === "rate_limited") toast("Voice input is busy. Try again in a moment.");
  });
}

async function askClaude(prompt, opts = {}) {
  if (!caps.sample) throw { code: "unavailable" };
  try { return await caps.sample.json(prompt, Object.assign({ modelTier: "quick" }, opts)); }
  catch (e) {
    if (e && ["key_not_set", "not_granted"].includes(e.code)) { caps.sample = null; caps.aiMessage = "Key not set"; renderCaps(); }
    throw e;
  }
}

/* ---------- Conversation widget ---------- */
function makeConvo(root, { onText, onSilence, inputLang }) {
  const c = { root, msgs: $(".msgs", root), chipsEl: $(".chips", root), input: $("input[type=text]", root), live: $(".live", root), mic: $(".mic", root), lang: inputLang, onSilence };
  c.mic.innerHTML = IC.mic;
  c.add = (who, content) => {
    const el = document.createElement("div");
    el.className = "msg " + who;
    if (who === "app") {
      el._line = content;
      el.innerHTML = '<div class="bubble"><p class="main"></p><p class="sub"></p></div><button type="button" class="replay" aria-label="Play again">' + IC.speaker + "</button>";
      fillBubble(el);
      $(".replay", el).addEventListener("click", () => speak(el._line));
    } else if (who === "user") {
      el.innerHTML = '<div class="bubble"><p></p></div>';
      $("p", el).textContent = content;
    } else {
      el.innerHTML = "<span></span>"; $("span", el).textContent = content;
    }
    c.msgs.appendChild(el);
    c.msgs.scrollTop = c.msgs.scrollHeight;
    return el;
  };
  c.say = (line, { speakIt = true } = {}) => { c.add("app", line); if (speakIt) speak(line); };
  c.thinking = (label = "Understanding") => { const el = c.add("sys", label); el.classList.add("thinking"); $("span", el).classList.add("dots"); return () => el.remove(); };
  c.chips = (list) => {
    c.chipsEl.innerHTML = "";
    (list || []).forEach(item => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip" + (item.try ? " try" : "") + (item.sim ? " sim" : "");
      b.textContent = typeof item.label === "string" ? item.label : pick(item.label);
      b._item = item;
      b.addEventListener("click", () => item.action ? item.action() : c.submit(item.value ?? b.textContent));
      c.chipsEl.appendChild(b);
    });
  };
  c.relabelChips = () => c.chipsEl.querySelectorAll(".chip").forEach(b => { const it = b._item; if (it && typeof it.label !== "string") b.textContent = pick(it.label); });
  c.submit = (text) => {
    const t = (text ?? c.input.value).trim();
    c.input.value = ""; c.live.textContent = "";
    if (!t) return;
    stopSpeaking();
    c.add("user", t);
    onText(t);
  };
  $("form", root).addEventListener("submit", e => { e.preventDefault(); c.submit(); });
  c.mic.addEventListener("click", () => startDictation(c));
  return c;
}
function fillBubble(el) {
  const line = el._line;
  const main = $(".main", el), sub = $(".sub", el);
  if (typeof line === "string") { main.textContent = line; sub.textContent = ""; sub.hidden = true; return; }
  if (S.lang === "hi") { main.textContent = line.hi; sub.textContent = line.rom || ""; sub.hidden = !line.rom; }
  else { main.textContent = line.en; sub.textContent = ""; sub.hidden = true; }
}

/* ---------- Patient intake ---------- */
let I;
const P = makeConvo($("#pConvo"), {
  inputLang: () => S.lang,
  onText: t => pAnswer(t),
  onSilence: () => { if (I && I.handler) P.say(L.areYouThere); }
});
function newIntake() {
  return { stage: 1, handler: null, last: null, consentAt: null, complaint: "", specialty: null, suggested: null, returning: false, prev: null, profile: {}, answers: [], safety: null, redFlag: false, reports: [], reportReads: [], brief: null, briefConfirmed: false, sentId: null, transcript: [], classifyReason: "", adaptiveCount: 0, adaptiveLive: false };
}
function pAsk(line, chips, handler, opts = {}) {
  I.last = line; I.handler = handler;
  P.say(line, opts);
  P.chips(chips || []);
  renderStepper(); renderPScreen();
}
function pAnswer(text) {
  if (!I.handler) { P.say(L.notUnderstood); return; }
  if (text.replace(/[\s.,!?।]/g, "").length < 1) { P.say(L.notUnderstood); return; }
  I.transcript.push({ q: typeof I.last === "string" ? I.last : I.last.en, a: text });
  const h = I.handler; I.handler = null; P.chips([]);
  h(text);
}
const ynChips = () => [{ label: YES, value: S.lang === "hi" ? "हाँ" : "Yes" }, { label: NO, value: S.lang === "hi" ? "नहीं" : "No" }];
const specChips = () => Object.keys(SPEC).map(k => ({ label: { hi: SPEC[k].hi, en: SPEC[k].label }, value: S.lang === "hi" ? SPEC[k].hi : SPEC[k].label }));

function startIntake(speakIt) {
  I = newIntake();
  P.msgs.innerHTML = "";
  askConsent(speakIt);
}
function askConsent(speakIt = true) {
  pAsk(L.consent, ynChips(), ans => {
    const yn = yesNo(ans);
    if (yn === true) { I.consentAt = nowISO(); askKnowDoctor(); }
    else if (yn === false) pAsk(L.consentNo, [{ label: { hi: "फिर से शुरू करें", en: "Start again" }, action: () => startIntake(true) }], null);
    else { P.say(L.yesNoAgain); askConsent(); }
  }, { speakIt });
}
function askKnowDoctor() {
  pAsk(L.knowDoctor, specChips().concat([{ label: { hi: "पता नहीं", en: "Not sure" }, value: S.lang === "hi" ? "पता नहीं" : "Not sure" }]), ans => {
    const m = matchSpec(ans);
    if (m) { chooseSpec(m); return; }
    if (isNo(ans) || /(पता नहीं|pata nahi|not sure|don't know|dont know)/i.test(ans)) { askDescribe(); return; }
    // They described a problem instead of naming a doctor: route it.
    if (ans.split(/\s+/).length >= 3) { onComplaint(ans); return; }
    askDescribe();
  });
}
function askDescribe() {
  pAsk(L.describe, TRY_COMPLAINT.map(t => ({ label: t, value: t, try: true })), onComplaint);
}
async function onComplaint(text) {
  I.complaint = text;
  const done = P.thinking("Finding the right doctor");
  let spec = "gp", red = false;
  try {
    const r = await askClaude(`You route a patient in India to the right type of doctor for SunoRx, a voice app. You do not diagnose. The patient said, in Hindi, English or Hinglish:\n"""${text}"""\nReply with only JSON like {"specialty":"gp","red_flag":false,"reason":"fever and headache"}.\nspecialty is one of "gp", "cardiology", "orthopaedics", "paediatrics": paediatrics when the patient is a child, orthopaedics for bones, joints, back pain or injuries, cardiology for heart symptoms or chest heaviness, otherwise gp.\nred_flag is true only for chest pain or pressure, severe breathing difficulty, fainting, heavy bleeding, signs of stroke, or seizures.\nreason names the symptoms that matched, under 8 English words, with no diagnosis.`);
    if (r && SPEC[r.specialty]) spec = r.specialty;
    red = !!(r && r.red_flag); I.classifyReason = (r && r.reason) || "";
  } catch { const f = classifyLocal(text); spec = f.spec; red = f.red; }
  done();
  I.suggested = spec;
  if (red) I.redFlagHint = true;
  askSuggest(spec);
}
function askSuggest(spec) {
  pAsk(L.suggest(spec), ynChips().concat([{ label: { hi: "दूसरा डॉक्टर", en: "Another doctor" }, value: S.lang === "hi" ? "दूसरा डॉक्टर" : "Another doctor" }]), ans => {
    const yn = yesNo(ans);
    if (/दूसरा|doosra|dusra|another|other/i.test(ans)) pickSpec();
    else if (yn === true) chooseSpec(spec);
    else if (yn === false) pickSpec();
    else { const m = matchSpec(ans); if (m) chooseSpec(m); else { P.say(L.yesNoAgain); askSuggest(spec); } }
  });
}
function classifyLocal(t) {
  const s = t.toLowerCase();
  const red = /(सीने में दर्द|seene mein dard|chest pain|साँस नहीं|saans nahi|बेहोश|behosh|faint|unconscious)/i.test(s);
  if (/(बच्च|बेटे|बेटी|bachch|bete|beti|baby|child|kid|son|daughter)/i.test(s)) return { spec: "paediatrics", red };
  if (/(सीन|seen|chest|दिल|dil\b|heart|धड़क|dhadak|saans|साँस|सांस|breath)/i.test(s)) return { spec: "cardiology", red };
  if (/(घुटन|ghut|knee|हड्डी|haddi|bone|कमर|kamar|back|joint|जोड़|chot|चोट|injur|fracture|kandha|कंधा|shoulder|पैर|pair)/i.test(s)) return { spec: "orthopaedics", red };
  return { spec: "gp", red };
}
function matchSpec(t) {
  if (/(सामान्य|samanya|general|\bgp\b|physician|फ़िज़िशियन)/i.test(t)) return "gp";
  if (/(दिल के|dil ke|heart doctor|cardio)/i.test(t)) return "cardiology";
  if (/(हड्डी के|haddi ke|bone doctor|ortho)/i.test(t)) return "orthopaedics";
  if (/(बच्चों के|bachchon ke|child doctor|children's doctor|paed|pedia)/i.test(t)) return "paediatrics";
  return null;
}
function pickSpec() {
  pAsk(L.pickSpec, specChips(), ans => {
    const m = matchSpec(ans) || (/(दिल|dil|heart)/i.test(ans) ? "cardiology" : /(हड्डी|haddi|bone)/i.test(ans) ? "orthopaedics" : /(बच्च|bachch|child)/i.test(ans) ? "paediatrics" : null);
    if (m) chooseSpec(m); else { P.say(L.notUnderstood); pickSpec(); }
  });
}
function chooseSpec(spec) {
  I.specialty = spec; I.stage = 2;
  askReturning();
}
function askReturning() {
  pAsk(L.returning(I.specialty), ynChips(), ans => {
    const yn = yesNo(ans);
    if (yn === true) askRecord();
    else if (yn === false) newFlow();
    else { P.say(L.yesNoAgain); askReturning(); }
  });
}
/* Returning patients: find a fictional record that has an approved plan */
function patientsWithHistory() {
  const seen = new Set(); const out = [];
  S.briefs.filter(b => S.plans[b.id]).sort((a, c) => c.createdAt.localeCompare(a.createdAt)).forEach(b => { const k = (b.profile.name || "").toLowerCase(); if (k && !seen.has(k)) { seen.add(k); out.push(b); } });
  return out;
}
function findRecord(text) {
  const t = text.toLowerCase().replace(/[^a-zऀ-ॿ ]/g, " ");
  const words = t.split(/\s+/).filter(w => w.length > 2);
  return patientsWithHistory().find(b => { const n = (b.profile.name || "").toLowerCase(); return words.some(w => n.split(/\s+/).includes(w)); }) || null;
}
function askRecord() {
  const known = patientsWithHistory();
  pAsk(L.findRecord, known.map(b => ({ label: b.profile.name + (b.example ? " (example)" : ""), value: b.profile.name })), ans => {
    const rec = findRecord(ans);
    if (rec) returningFlow(rec);
    else { P.say(L.notFound); newFlow(); }
  });
}
function prevSummary(rec) {
  const plan = S.plans[rec.id];
  const logs = S.log.filter(l => l.briefId === rec.id);
  const taken = logs.filter(l => l.kind === "dose" && l.status === "taken").length;
  const missed = logs.filter(l => l.kind === "dose" && l.status === "missed").length;
  const testDone = S.tests[rec.id] === "done";
  const meds = plan.rx.medicines.map(m => [m.name, m.strength].filter(Boolean).join(" "));
  const issues = [];
  if (plan.rx.tests.length && !testDone) issues.push(`Prescribed test not confirmed done: ${plan.rx.tests.join(", ")}`);
  if (missed) issues.push(`${missed} missed dose${missed > 1 ? "s" : ""} self-reported`);
  logs.filter(l => l.kind === "question").forEach(l => issues.push(l.text));
  const lastCheckin = logs.filter(l => l.kind === "checkin").sort((a, c) => c.at.localeCompare(a.at))[0];
  return { rec, plan, meds, tests: plan.rx.tests, taken, missed, testDone, issues, lastCheckin: lastCheckin ? lastCheckin.text : "", date: plan.confirmedAt, complaint: rec.brief.complaint };
}
function returningFlow(rec) {
  I.returning = true;
  I.prev = prevSummary(rec);
  I.profile = { ...rec.profile };
  I.previousId = rec.id;
  const p = I.prev, first = (rec.profile.name || "").split(" ")[0];
  const medsHi = p.meds.join(" और "), medsRom = p.meds.join(" aur "), medsEn = p.meds.join(" and ");
  const t = p.tests.join(", ");
  const line = {
    hi: `नमस्ते ${first}, आपका रिकॉर्ड मिल गया। ${fmtDate(p.date)} को ${p.plan.doctor} ने ${medsHi} दी थी${t ? ` और ${t} करवाने को कहा था` : ""}। अब आप कैसा महसूस कर रहे हैं, और क्या बदला है?`,
    rom: `Namaste ${first}, aapka record mil gaya. ${fmtDate(p.date)} ko ${p.plan.doctor} ne ${medsRom} di thi${t ? ` aur ${t} karvaane ko kaha tha` : ""}. Ab aap kaisa mehsoos kar rahe hain, aur kya badla hai?`,
    en: `Hello ${first}, I found your record. On ${fmtDate(p.date)}, ${p.plan.doctor} prescribed ${medsEn}${t ? ` and asked for ${t}` : ""}. How are you feeling now, and what has changed?`
  };
  pAsk(line, [], ans => { I.changes = ans; if (!I.complaint) I.complaint = ans; askSafety(); });
}
function newFlow() {
  const qs = I.specialty === "paediatrics" ? CHILD_Q : PROFILE_Q;
  if (I.specialty === "paediatrics") P.say(L.childIntro);
  askSeries(qs, (k, v) => { I.profile[k] = v; }, () => { if (!I.complaint) askMainProblem(); else askSafety(); });
}
function askMainProblem(prefix) {
  const line = prefix ? { hi: prefix.hi + " " + L.mainProblem.hi, rom: prefix.rom + " " + L.mainProblem.rom, en: prefix.en + " " + L.mainProblem.en } : L.mainProblem;
  pAsk(line, TRY_COMPLAINT.map(t => ({ label: t, value: t, try: true })), ans => { I.complaint = ans; askSafety(); });
}
function askSeries(qs, store, done, i = 0, prefix = null) {
  if (i >= qs.length) { if (prefix) P.say(prefix, { speakIt: true }); done(); return; }
  const q = qs[i];
  const line = prefix ? { hi: prefix.hi + " " + q.hi, rom: prefix.rom + " " + q.rom, en: prefix.en + " " + q.en } : q;
  pAsk(line, [], ans => {
    store(q.key, ans, q);
    askSeries(qs, store, done, i + 1, L.ack(ans.length > 40 ? ans.slice(0, 40) + "…" : ans));
  });
}
function askSafety() {
  I.stage = 2;
  pAsk(L.safety, ynChips(), ans => {
    let yn = yesNo(ans);
    if (yn === null && /(दर्द|dard|pain|saans|साँस|सांस|breath|behosh|बेहोश|faint)/i.test(ans)) yn = true;
    if (yn === null) { P.say(L.yesNoAgain); askSafety(); return; }
    I.safety = yn ? "urgent" : "clear";
    if (yn) showEmergency(() => adaptiveNext());
    else adaptiveNext();
  });
}
function showEmergency(then) {
  I.redFlag = true; I.safety = "urgent";
  pAsk(L.emergency, [{ label: { hi: "आगे बढ़ें (डेमो)", en: "Continue (demo)" }, action: () => { P.chips([]); I.handler = null; then(); } }], null);
}

/* Adaptive, specialty-specific questioning: Claude picks each next question from earlier answers */
async function adaptiveNext() {
  I.stage = 3; renderStepper();
  if (I.adaptiveCount >= MAX_ADAPTIVE) { askReports(); return; }
  const spec = SPEC[I.specialty];
  const pairs = I.transcript.map(t => `Q: ${t.q}\nA: ${t.a}`).join("\n");
  const prev = I.prev ? `Returning patient. Last visit (${fmtDate(I.prev.date)}): ${I.prev.complaint}. ${I.prev.plan.doctor} prescribed ${I.prev.meds.join(", ")}${I.prev.tests.length ? "; tests ordered: " + I.prev.tests.join(", ") : ""}. Self-reported doses: ${I.prev.taken} taken, ${I.prev.missed} missed. Test done: ${I.prev.testDone ? "yes" : "not confirmed"}. ${I.prev.lastCheckin}` : "New patient.";
  const done = P.thinking("Choosing the next question");
  let r = null;
  try {
    r = await askClaude(`You are SunoRx's voice intake assistant preparing a ${spec.label} doctor's brief in India. You never diagnose or suggest treatment. Ask the ONE most useful next question.\n${prev}\nPatient profile: ${JSON.stringify(I.profile)}\nChief complaint: ${I.complaint}\nConversation so far:\n${pairs}\nWhat this specialty needs: ${spec.focus}.${I.prev ? " For a returning patient, first ask about changes since the last visit, whether the prescribed tests were done, how the medicines worked, and any side effects." : ""}${I.specialty === "paediatrics" ? " A parent is answering for the child." : ""}\nRules: one short question under 15 words; never repeat something already answered; build on the latest answer. Set done to true when the doctor has enough (onset, severity and the specialty essentials) — you have asked ${I.adaptiveCount} of at most ${MAX_ADAPTIVE}. Set urgent to true if any answer suggests an emergency: chest pain or pressure, severe breathlessness, fainting, heavy bleeding, stroke signs, seizure, or a child who is very drowsy or not drinking.\nReply with only JSON: {"done":false,"urgent":false,"label":"2-4 word English field name","question_hi":"simple everyday Hindi in Devanagari, using आप","question_rom":"the same in Roman-script Hinglish","question_en":"the same in English"}`);
    if (r && !r.done && !r.question_en) r = null;
  } catch { r = null; }
  done();
  if (r) {
    I.adaptiveLive = true;
    if (r.urgent && I.safety !== "urgent") { showEmergency(() => adaptiveNext()); return; }
    if (r.done) { askReports(); return; }
    const q = { key: "q" + I.adaptiveCount, label: r.label || "Answer", hi: r.question_hi || r.question_en, rom: r.question_rom || "", en: r.question_en };
    I.adaptiveCount += 1;
    pAsk(q, [], ans => { I.answers.push({ key: q.key, label: q.label, q: q.en, a: ans, adaptive: true }); adaptiveNext(); });
    return;
  }
  // Backup: built-in list, skipping what was already answered
  const list = (I.prev ? [{ key: "testDone", label: "Prescribed test done", hi: `क्या आपने ${I.prev.tests.join(", ") || "जाँच"} करवा ली?`, rom: `Kya aapne ${I.prev.tests.join(", ") || "jaanch"} karva li?`, en: `Did you get the ${I.prev.tests.join(", ") || "test"} done?` }, SEVERITY_Q] : SPEC_Q[I.specialty])
    .filter(q => !I.answers.some(a => a.key === q.key));
  if (!list.length || I.adaptiveCount >= 4) { askReports(); return; }
  const q = list[0]; I.adaptiveCount += 1;
  pAsk(q, [], ans => { I.answers.push({ key: q.key, label: q.label, q: q.en, a: ans }); adaptiveNext(); });
}
function askReports() {
  pAsk(L.reports, [
    { label: { hi: "फ़ोटो भेजें", en: "Send photo" }, action: () => $("#reportFile").click() },
    { label: { hi: "रिपोर्ट नहीं है", en: "No report" }, value: S.lang === "hi" ? "रिपोर्ट नहीं है" : "No report" }
  ], ans => {
    const yn = yesNo(ans);
    if (yn === true || (/(photo|फ़ोटो|फोटो|report hai|रिपोर्ट है)/i.test(ans) && yn !== false)) {
      pAsk(L.reportTap, [{ label: { hi: "फ़ोटो भेजें", en: "Send photo" }, action: () => $("#reportFile").click() }, { label: { hi: "रिपोर्ट नहीं है", en: "No report" }, value: S.lang === "hi" ? "रिपोर्ट नहीं है" : "No report" }], () => summarize());
    } else summarize();
  });
}
$("#reportFile").addEventListener("change", async (e) => {
  const file = e.target.files && e.target.files[0]; e.target.value = "";
  if (!file || !I) return;
  try {
    const url = await resizeImage(file, 420, "dataurl");
    I.reports.push(url);
    P.add("user", S.lang === "hi" ? "रिपोर्ट की फ़ोटो भेजी" : "Sent a report photo");
    P.say(L.reportGot);
    I.handler = null; P.chips([]);
    renderPScreen();
    await readReport(file);
    summarize();
  } catch { toast("Couldn't read that image. Try another photo."); }
});
function resizeImage(file, max, as) {
  return new Promise((res, rej) => {
    const img = new Image(); const r = new FileReader();
    r.onload = () => { img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); if (as === "blob") c.toBlob(b => b ? res(b) : rej(), "image/jpeg", 0.85); else res(c.toDataURL("image/jpeg", 0.72)); }; img.onerror = rej; img.src = r.result; };
    r.onerror = rej; r.readAsDataURL(file);
  });
}
async function readReport(file) {
  if (!caps.sample || !caps.images) { I.reportReads.push({ kind: "Photo attached", results: [], summary_en: "Not read automatically in this view; the doctor can open the photo." }); renderPScreen(); return; }
  const done = P.thinking("Reading the report");
  try {
    const blob = await resizeImage(file, 1600, "blob");
    const r = await askClaude(`This image is a photo a patient in India uploaded as a medical report for their doctor. Read it carefully. If it is not a medical report, say so. Do not interpret results beyond what the report itself states, and do not diagnose.\nReply with only JSON: {"is_report":true,"kind":"e.g. Blood test (CBC)","date":"as printed, or empty","results":[{"name":"","value":"with unit","range":"reference range as printed, or empty","flag":"high|low|normal|"}],"summary_en":"one sentence listing values the report itself marks as out of range, or 'All listed values within the printed ranges'"}\nInclude at most 12 results; prefer the ones marked abnormal.`, { modelTier: "default", images: [blob] });
    if (r && r.is_report === false) I.reportReads.push({ kind: "Not a medical report", results: [], summary_en: "The photo did not look like a medical report." });
    else if (r) I.reportReads.push({ kind: r.kind || "Report", date: r.date || "", results: Array.isArray(r.results) ? r.results.slice(0, 12) : [], summary_en: r.summary_en || "" });
  } catch { I.reportReads.push({ kind: "Photo attached", results: [], summary_en: "Couldn't read this photo automatically; the doctor can open it." }); }
  done();
  renderPScreen();
}
async function summarize(correction) {
  I.stage = 3;
  const done = P.thinking("Preparing your summary");
  const pairs = I.transcript.map(t => `Q: ${t.q}\nA: ${t.a}`).join("\n");
  const reports = I.reportReads.map(r => `${r.kind}${r.date ? " (" + r.date + ")" : ""}: ${r.summary_en} ${r.results.map(x => `${x.name} ${x.value}${x.flag && x.flag !== "normal" ? " [" + x.flag + "]" : ""}`).join("; ")}`).join("\n") || "None provided";
  const prevIssues = I.prev ? I.prev.issues.join("; ") : "";
  let b;
  try {
    b = await askClaude(`You write a doctor's pre-consultation brief for SunoRx, a voice app in India. Below is the patient's intake conversation (questions in English; answers in Hindi, English or Hinglish).\nSpecialty: ${SPEC[I.specialty].label}. Patient: ${I.returning ? `returning. Last visit: ${I.prev.complaint}; prescribed ${I.prev.meds.join(", ")}; open follow-up issues: ${prevIssues || "none"}` : "new"}${I.specialty === "paediatrics" ? "; a parent is answering for a child" : ""}.\nProfile: ${JSON.stringify(I.profile)}\nUploaded reports: ${reports}\n${pairs}\n${correction ? `The patient then corrected the summary: """${correction}""". Apply this correction.\n` : ""}Reply with only JSON:\n{"complaint":"","onset":"","severity":"","history":"","conditions":"","daily_medicines":"","allergies":"","vitals":"","height_weight":"","investigations":"","previous_follow_up_issues":"","changes_since_last_visit":"","other_answers":"","warning_signs":[],"readback_hi":"","readback_rom":"","readback_en":""}\nRules: brief fields in short clinical English; "Not mentioned" when unknown; never diagnose or suggest treatment. investigations summarises the uploaded reports only. warning_signs lists urgent symptoms mentioned (empty array if none). readback_hi: what you understood about the main problem, for the patient, in simple everyday Hindi in Devanagari, 1 or 2 short sentences, under 30 words, addressing them as आप. readback_rom: the same in Roman-script Hinglish. readback_en: the same in plain English.`, { modelTier: "default" });
    if (!b || !b.readback_en) throw new Error("bad");
  } catch { b = summaryLocal(correction); }
  done();
  if (I.prev && (!b.previous_follow_up_issues || b.previous_follow_up_issues === "Not mentioned")) b.previous_follow_up_issues = prevIssues || "None";
  I.brief = b;
  renderPScreen();
  askConfirm();
}
function summaryLocal(correction) {
  const a = Object.fromEntries(I.answers.map(x => [x.key, x.a]));
  const c = I.complaint;
  return {
    complaint: c, onset: a.onset || "Not mentioned", severity: a.severity || "Not mentioned", history: I.returning ? `Returning; last visit for ${I.prev.complaint}` : "Not mentioned",
    conditions: I.profile.conditions || "Not mentioned", daily_medicines: I.profile.medicines || "Not mentioned", allergies: I.profile.allergies || "Not mentioned",
    vitals: I.profile.readings || "Not mentioned", height_weight: I.profile.heightWeight || "Not mentioned",
    investigations: I.reportReads.map(r => `${r.kind}: ${r.summary_en}`).join("; ") || "None provided",
    previous_follow_up_issues: I.prev ? (I.prev.issues.join("; ") || "None") : "",
    changes_since_last_visit: I.changes || "", other_answers: I.answers.filter(x => x.key !== "onset" && x.key !== "severity").map(x => `${x.label}: ${x.a}`).join("; ") + (correction ? `; Correction: ${correction}` : ""),
    warning_signs: I.safety === "urgent" ? ["Reported chest pain, breathing trouble or fainting"] : [],
    readback_hi: `आपने बताया: “${c}”।`, readback_rom: `Aapne bataya: “${c}”.`, readback_en: `You told me: “${c}”.`
  };
}
function askConfirm() {
  const rb = { hi: I.brief.readback_hi, rom: I.brief.readback_rom, en: I.brief.readback_en };
  pAsk(L.confirm(rb), ynChips(), ans => {
    const yn = yesNo(ans);
    if (yn === true) sendBrief();
    else if (yn === false) pAsk(L.whatWrong, [], fix => summarize(fix));
    else summarize(ans);
  });
}
function sendBrief() {
  I.briefConfirmed = true;
  const id = "b-" + Date.now().toString(36);
  const rec = { id, example: false, status: "waiting", createdAt: nowISO(), consentAt: I.consentAt, specialty: I.specialty, returning: I.returning, previousId: I.previousId || null,
    redFlag: I.redFlag || !!I.redFlagHint || !!(I.brief.warning_signs && I.brief.warning_signs.length),
    profile: { ...I.profile }, brief: { ...I.brief, changes_since_last_visit: I.brief.changes_since_last_visit || I.changes || "" },
    answers: I.answers.slice(), reports: I.reports.slice(), reportReads: I.reportReads.slice(), transcript: I.transcript.slice(), adaptive: I.adaptiveLive };
  if (!rec.profile.name) rec.profile.name = I.specialty === "paediatrics" ? "Child (name not given)" : "New patient";
  S.briefs.unshift(rec); I.sentId = id; save();
  ui.selected = id;
  pAsk(L.sent(SPEC[I.specialty].doctor), [
    { label: { hi: "डॉक्टर क्या देखते हैं", en: "See what the doctor sees" }, action: () => setTab("doctor") },
    { label: { hi: "नई बातचीत", en: "Start again" }, action: () => startIntake(true) }
  ], null);
  renderQueueBadge();
}

function reportReadsHTML(reads) {
  return (reads || []).map(r => `<div style="margin-top:8px"><p style="margin:0;font-weight:700">${esc(r.kind)}${r.date ? ` <span class="pill">${esc(r.date)}</span>` : ""}</p><p class="empty-state" style="margin:2px 0 6px">${esc(r.summary_en)}</p>${r.results && r.results.length ? `<div class="rx-tablewrap"><table class="results"><tbody>${r.results.map(x => `<tr><td>${esc(x.name)}</td><td class="mono ${x.flag === "high" ? "flag-high" : x.flag === "low" ? "flag-low" : ""}">${esc(x.value)}${x.flag && x.flag !== "normal" ? " ▲".replace("▲", x.flag === "low" ? "▼" : "▲") : ""}</td><td class="empty-state">${esc(x.range || "")}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>`).join("");
}
function renderPScreen() {
  const el = $("#pScreen");
  if (!I) { el.innerHTML = ""; return; }
  const spec = I.specialty || I.suggested;
  const qs = I.specialty === "paediatrics" ? CHILD_Q : PROFILE_Q;
  const profRows = qs.map(q => { const v = I.profile[q.key]; return `<dt>${esc(q.label)}</dt><dd class="${v ? "" : "empty"}">${v ? esc(v) : "—"}</dd>`; }).join("");
  let html = `<div class="screen-title"><h2>Patient's screen</h2><span class="pill ex">What the phone shows</span></div>`;
  if (I.safety === "urgent") html += `<div class="alertbox" role="alert"><div class="call108">108</div><div><strong>${S.lang === "hi" ? "तुरंत 108 पर कॉल करें" : "Call 108 now"}</strong><br><span>${S.lang === "hi" ? "या नज़दीकी अस्पताल जाएँ। डॉक्टर को बता दिया गया है।" : "or go to the nearest hospital. The doctor has been alerted."}</span><br><span class="pill sim" style="margin-top:4px">Call is simulated in this prototype</span></div></div>`;
  html += `<div class="box"><h3>Consent ${I.consentAt ? '<span class="pill ok">Given</span>' : '<span class="pill warn">Needed first</span>'}</h3><p class="empty-state" style="margin:0">Answers are shared only with the chosen doctor. Fictional records, stored in this browser only.</p></div>`;
  if (I.consentAt) html += `<div class="box"><h3>Doctor ${spec ? (I.specialty ? `<span class="pill ok">Chosen</span>` : `<span class="pill warn">Suggested</span>`) : ""}</h3>${spec ? `<dl class="kv"><dt>Specialty</dt><dd>${esc(SPEC[spec].label)}</dd><dt>Doctor</dt><dd>${esc(SPEC[spec].doctor)}</dd>${I.classifyReason ? `<dt>Matched on</dt><dd>${esc(I.classifyReason)}</dd>` : ""}</dl>` : `<p class="empty-state" style="margin:0">Pick a doctor, or say “not sure” and describe the problem.</p>`}</div>`;
  if (I.returning && I.prev) {
    const p = I.prev;
    html += `<div class="box soft"><h3>Previous visit <span class="pill accent">Returning</span></h3><dl class="kv"><dt>Patient</dt><dd>${esc(I.profile.name)}, ${esc(I.profile.age)}</dd><dt>Visit</dt><dd>${fmtDate(p.date)} · ${esc(p.plan.doctor)}</dd><dt>Problem</dt><dd>${esc(p.complaint)}</dd><dt>Prescribed</dt><dd>${esc(p.meds.join(", "))}</dd>${p.tests.length ? `<dt>Tests</dt><dd>${esc(p.tests.join(", "))} ${p.testDone ? '<span class="pill ok">Done</span>' : '<span class="pill warn">Not confirmed</span>'}</dd>` : ""}<dt>Doses</dt><dd>${p.taken} taken · ${p.missed} missed <span class="pill self">Self-reported</span></dd><dt>What changed</dt><dd class="${I.changes ? "" : "empty"}">${I.changes ? esc(I.changes) : "—"}</dd></dl></div>`;
  } else if (I.stage >= 2 && I.specialty) html += `<div class="box"><h3>Health profile <span class="pill">${I.specialty === "paediatrics" ? "Parent answering" : "New patient"}</span></h3><dl class="kv">${profRows}</dl></div>`;
  if (I.safety) html += `<div class="box"><h3>Warning-sign check ${I.safety === "urgent" ? '<span class="pill danger">Warning sign</span>' : '<span class="pill ok">Clear</span>'}</h3><p class="empty-state" style="margin:0">Chest pain, breathing trouble, fainting</p></div>`;
  if (I.answers.length) html += `<div class="box"><h3>${esc(SPEC[I.specialty].label)} questions ${I.adaptiveLive ? '<span class="pill accent">Adaptive</span>' : '<span class="pill">Built-in list</span>'}</h3>${I.adaptiveLive ? '<p class="adaptive-note">Each question is chosen from the answers before it.</p>' : ""}<ul class="answers">${I.answers.map(a => `<li><span>${esc(a.label)}</span>${esc(a.a)}</li>`).join("")}</ul></div>`;
  if (I.reports.length) html += `<div class="box"><h3>Reports</h3><div class="thumbs">${I.reports.map(u => `<img src="${u}" alt="Uploaded report">`).join("")}</div>${reportReadsHTML(I.reportReads)}</div>`;
  if (I.brief) html += `<div class="box soft"><h3>Summary ${I.briefConfirmed ? '<span class="pill ok">Sent to doctor</span>' : '<span class="pill warn">Waiting for “Haan”</span>'}</h3><p style="margin:0;font-size:17px">${esc(S.lang === "hi" ? I.brief.readback_hi : I.brief.readback_en)}</p>${S.lang === "hi" ? `<p class="empty-state" style="margin:2px 0 0">${esc(I.brief.readback_rom)}</p>` : ""}${I.briefConfirmed ? "" : `<div class="yn" aria-hidden="true"><span class="y">${pick(YES)}</span><span class="n">${pick(NO)}</span></div>`}</div>`;
  el.innerHTML = html;
}

/* ---------- Doctor ---------- */
const docState = {}; // per brief: {rx, reviewed}
function renderQueueBadge() {
  const n = S.briefs.filter(b => b.status === "waiting").length;
  const b = $("#queueBadge"); b.textContent = n; b.hidden = n === 0;
}
function renderQueue() {
  const ul = $("#queue");
  if (!ui.selected || !S.briefs.find(b => b.id === ui.selected)) ui.selected = (S.briefs.find(b => b.status === "waiting") || S.briefs[0] || {}).id;
  $("#queueMeta").textContent = `${S.briefs.filter(b => b.status === "waiting").length} waiting`;
  ul.innerHTML = S.briefs.map(b => `<li><button type="button" class="qitem" data-id="${b.id}" aria-current="${b.id === ui.selected}">
    <span class="nm"><span>${esc(b.profile.name)}${b.profile.age ? `, ${esc(b.profile.age)}` : ""}</span><span class="mono" style="color:var(--muted);font-weight:400">${fmtWhen(b.createdAt)}</span></span>
    <span class="ln">${esc(b.brief.complaint)}</span>
    <span class="tags"><span class="pill accent">${esc(SPEC[b.specialty].label)}</span>${b.returning ? '<span class="pill">Returning</span>' : ""}${b.redFlag ? '<span class="pill danger">Warning sign</span>' : ""}${b.status === "prescribed" ? '<span class="pill ok">Plan sent</span>' : '<span class="pill warn">Waiting</span>'}${b.example ? '<span class="pill ex">Example</span>' : ""}</span>
  </button></li>`).join("") || `<li class="empty-state" style="padding:12px">No patients yet.</li>`;
  ul.querySelectorAll(".qitem").forEach(btn => btn.addEventListener("click", () => { ui.selected = btn.dataset.id; renderDoctor(); }));
}
function renderDoctor() { renderQueue(); renderBrief(); renderQueueBadge(); }
function briefSpeech(b) {
  const p = b.profile, x = b.brief;
  return `${p.name}, ${p.age || "age not given"}. ${b.returning ? "Returning patient. " : ""}${x.complaint}. Since: ${x.onset}. Severity: ${x.severity}. ${x.warning_signs && x.warning_signs.length ? "Warning signs: " + x.warning_signs.join(", ") + "." : ""} ${x.previous_follow_up_issues && x.previous_follow_up_issues !== "None" ? "Open follow-up issues: " + x.previous_follow_up_issues + "." : ""}`;
}
function historyHTML(b) {
  // Longitudinal history: earlier visits of the same patient (by name), with plans and self-reported adherence
  const name = (b.profile.name || "").toLowerCase();
  const earlier = S.briefs.filter(x => x.id !== b.id && (x.profile.name || "").toLowerCase() === name && S.plans[x.id]).sort((a, c) => c.createdAt.localeCompare(a.createdAt));
  if (!earlier.length) return "";
  return `<div class="box"><h3>Patient history</h3><ul class="timeline">${earlier.map(x => { const p = S.plans[x.id]; const ps = prevSummary(x); return `<li><time>${fmtDate(p.confirmedAt)}</time><span><strong>${esc(x.brief.complaint)}</strong> · ${esc(p.doctor)}<br>${esc(ps.meds.join(", "))}${ps.tests.length ? ` · Tests: ${esc(ps.tests.join(", "))} ${ps.testDone ? "(done)" : "(not confirmed)"}` : ""}<br><span class="empty-state">Doses: ${ps.taken} taken, ${ps.missed} missed</span> <span class="pill self">Self-reported</span></span></li>`; }).join("")}</ul></div>`;
}
function renderBrief() {
  const pane = $("#briefPane");
  const b = S.briefs.find(x => x.id === ui.selected);
  if (!b) { pane.innerHTML = `<div class="brief-body"><p class="empty-state">Select a patient from the queue.</p></div>`; return; }
  const x = b.brief, p = b.profile, plan = S.plans[b.id];
  const ds = docState[b.id] || (docState[b.id] = { rx: null, reviewed: false });
  const field = (k, v) => `<dt>${k}</dt><dd class="${!v || v === "Not mentioned" ? "empty" : ""}">${esc(v || "Not mentioned")}</dd>`;
  const updates = S.log.filter(l => l.briefId === b.id).sort((a, c) => c.at.localeCompare(a.at));
  let html = `<div class="card-head"><div class="brief-name"><h2>${esc(p.name)}</h2><span class="meta">${esc([p.age && (p.age + " yrs"), p.heightWeight].filter(Boolean).join(" · "))}</span></div>
    <div class="row"><span class="pill accent">${esc(SPEC[b.specialty].label)} · ${esc(SPEC[b.specialty].doctor)}</span>${b.returning ? '<span class="pill">Returning</span>' : ""}${b.consentAt ? '<span class="pill ok">Consent given</span>' : ""}${b.example ? '<span class="pill ex">Example</span>' : ""}</div></div>
  <div class="brief-body">`;
  if (b.redFlag || (x.warning_signs && x.warning_signs.length)) html += `<div class="alertbox" role="alert"><strong>Warning sign</strong><span>${esc((x.warning_signs && x.warning_signs.join(", ")) || "Patient reported chest pain, breathing trouble or fainting")}. The patient was told to call 108.</span></div>`;
  html += `<div class="box"><h3>Pre-consultation brief <button type="button" class="ghost" id="playBrief">${IC.speaker} Play brief</button></h3><dl class="kv">
    ${field("Chief complaint", x.complaint)}${field("Onset", x.onset)}${field("Severity", x.severity)}${x.changes_since_last_visit ? field("Since last visit", x.changes_since_last_visit) : ""}${x.previous_follow_up_issues ? field("Open follow-ups", x.previous_follow_up_issues) : ""}${field("History", x.history)}${field("Conditions", x.conditions)}${field("Medicines", x.daily_medicines)}${field("Allergies", x.allergies)}${field("Vitals", x.vitals)}${field("Height / weight", x.height_weight || p.heightWeight)}${field("Investigations", x.investigations)}${x.other_answers ? field("Other answers", x.other_answers) : ""}
  </dl>${b.reports && b.reports.length ? `<p class="eyebrow" style="margin-top:10px">Uploaded reports</p><div class="thumbs">${b.reports.map(u => `<img src="${u}" alt="Patient report">`).join("")}</div>${reportReadsHTML(b.reportReads)}` : ""}
  ${b.transcript && b.transcript.length ? `<details style="margin-top:10px"><summary>Full conversation (${b.transcript.length} answers${b.adaptive ? ", adaptive questions" : ""})</summary><div class="transcript">${b.transcript.map(t => `<p><span>${esc(t.q)}</span><br>${esc(t.a)}</p>`).join("")}</div></details>` : ""}</div>`;
  html += historyHTML(b);

  if (plan) {
    html += `<div class="box soft"><h3>Approved by the doctor <span class="pill ok">Sent ${fmtWhen(plan.confirmedAt)}</span></h3>${rxSummaryHTML(plan.rx)}<p class="empty-state" style="margin:8px 0 0">Approved by ${esc(plan.doctor)}. SunoRx cannot change it; only the doctor can.</p><div class="row" style="margin-top:10px"><button type="button" class="cta secondary" id="openAfter">Open patient's aftercare</button></div></div>`;
  } else {
    html += `<div class="box"><h3>Consultation: dictate notes</h3>
      <p class="empty-state" style="margin:0 0 8px">Speak findings, medicines, tests and instructions. SunoRx drafts the notes and prescription; nothing reaches the patient until you approve. Say a change like “Change duration to seven days”.</p>
      <form class="dict-row" id="docForm" autocomplete="off"><button type="button" class="mic" id="docMic" aria-label="Speak"></button><div class="field"><input id="dInput" type="text" placeholder="Dictate or type the consultation"><div class="live" id="dLive"></div></div><button type="submit" class="send">Send</button></form>
      ${ds.rx ? "" : `<div class="chips" style="padding:8px 0 0"><button type="button" class="chip try" id="tryRx">${esc(TRY_RX)}</button></div>`}
      <div id="rxArea"></div></div>`;
  }
  html += `<div class="box"><h3>Patient updates</h3>${updates.length ? `<ul class="timeline">${updates.map(u => `<li><time>${fmtWhen(u.at)}</time><span>${logPill(u)}${esc(u.text)}</span></li>`).join("")}</ul>` : `<p class="empty-state" style="margin:0">Self-reported doses, test status, questions and check-ins from the patient appear here.</p>`}</div>`;
  html += `</div>`;
  pane.innerHTML = html;

  $("#playBrief").addEventListener("click", () => speak(briefSpeech(b), "en"));
  if (plan) { $("#openAfter").addEventListener("click", () => { ui.planId = b.id; setTab("after"); }); return; }

  const target = { input: $("#dInput"), live: $("#dLive"), mic: $("#docMic"), lang: () => "en", submit: () => docSubmit(b, target.input.value), onSilence: () => toast("Didn't hear anything. Tap the mic and speak.") };
  target.mic.innerHTML = IC.mic;
  target.mic.addEventListener("click", () => startDictation(target));
  $("#docForm").addEventListener("submit", e => { e.preventDefault(); docSubmit(b, target.input.value); });
  const tr = $("#tryRx"); if (tr) tr.addEventListener("click", () => docSubmit(b, TRY_RX));
  renderRx(b);
}
function logPill(u) {
  if (u.kind === "alert") return '<span class="pill danger">Alert</span> ';
  if (u.kind === "question") return '<span class="pill warn">Question</span> ';
  if (u.kind === "rx") return '<span class="pill ok">Approved</span> ';
  if (u.self) return '<span class="pill self">Self-reported</span> ';
  return "";
}
function rxSummaryHTML(rx) {
  return `<dl class="kv">${rx.findings ? `<dt>Findings</dt><dd>${esc(rx.findings)}</dd>` : ""}<dt>Medicines</dt><dd>${rx.medicines.map(m => esc([m.name, m.strength, m.dose, m.frequency, m.timing !== "any" ? m.timing : "", m.duration_days ? m.duration_days + " days" : ""].filter(Boolean).join(", "))).join("<br>") || "None"}</dd>${rx.tests && rx.tests.length ? `<dt>Tests</dt><dd>${esc(rx.tests.join(", "))}</dd>` : ""}${rx.advice ? `<dt>Instructions</dt><dd>${esc(rx.advice)}</dd>` : ""}${rx.follow_up_days ? `<dt>Follow-up</dt><dd>In ${rx.follow_up_days} days</dd>` : ""}</dl>`;
}
async function docSubmit(b, raw) {
  const text = (raw || "").trim();
  const inp = $("#dInput"); if (inp) inp.value = "";
  if (!text) return;
  stopSpeaking();
  const ds = docState[b.id];
  if (/^(ok(ay)?[, ]*)?(confirm|confirmed|approve|approved|send it)\b/i.test(text)) { ds.reviewed = true; confirmRx(b); return; }
  ds.reviewed = false;
  setRxStatus(`<span class="dots">${ds.rx ? "Applying change" : "Drafting notes and prescription"}</span>`);
  if (!ds.rx) {
    let rx;
    try {
      rx = await askClaude(`Turn a doctor's dictation in India into structured consultation notes and a DRAFT prescription for SunoRx. The doctor will review and approve it; you must not add anything they did not say. The dictation may mix English and Hindi and may contain speech-recognition errors.\nDictation: """${text}"""\nReply with only JSON:\n{"findings":"","advice":"","tests":[],"follow_up_days":null,"medicines":[{"name":"","strength":"","dose":"1 tablet","frequency":"twice a day","times":["morning","night"],"timing":"after food","duration_days":5,"uncertain":false,"alternatives":[]}]}\nRules: findings = the doctor's own findings or diagnosis, as said. advice = non-medicine instructions, as said. Never add medicines, doses or tests. times uses only "morning", "afternoon", "night" (once a day = morning unless the doctor says night; twice = morning and night; three times = all three). timing is "after food", "before food" or "any". Use null for numbers that were not said. Set uncertain to true when a medicine name looks misheard or is not a real medicine, and put up to 3 likely real medicine names in alternatives, most likely first; otherwise alternatives is empty.`);
      if (!rx || !Array.isArray(rx.medicines)) throw new Error("bad");
    } catch { rx = rxLocal(text); }
    ds.rx = normalizeRx(rx);
  } else {
    let rx;
    try {
      rx = await askClaude(`A doctor is correcting a draft prescription by voice. Current draft JSON:\n${JSON.stringify(ds.rx)}\nDoctor's correction: """${text}"""\nApply only this correction and reply with only the full updated JSON in the same shape. Keep everything else unchanged. If a changed medicine name looks misheard, set its uncertain to true with up to 3 alternatives.`);
      if (!rx || !Array.isArray(rx.medicines)) throw new Error("bad");
    } catch { rx = correctLocal(ds.rx, text); }
    ds.rx = normalizeRx(rx);
  }
  renderBrief();
  speak(rxReadback(ds.rx), "en");
}
function setRxStatus(html) { const a = $("#rxArea"); if (a) a.innerHTML = `<p class="empty-state" style="margin:10px 0 0">${html}</p>`; }
function normalizeRx(rx) {
  return {
    findings: rx.findings || "", advice: rx.advice || "", tests: Array.isArray(rx.tests) ? rx.tests.filter(Boolean) : [], follow_up_days: Number(rx.follow_up_days) || null,
    medicines: (rx.medicines || []).map(m => ({ name: String(m.name || "").trim(), strength: String(m.strength || "").trim(), dose: String(m.dose || "1 tablet"), frequency: String(m.frequency || ""),
      times: (Array.isArray(m.times) ? m.times : []).filter(t => TIMES[t]).length ? m.times.filter(t => TIMES[t]) : ["morning"], timing: m.timing || "any", duration_days: Number(m.duration_days) || null, uncertain: !!m.uncertain, alternatives: Array.isArray(m.alternatives) ? m.alternatives.slice(0, 3) : [] }))
  };
}
function rxReadback(rx) {
  const meds = rx.medicines.map(m => [m.name, m.strength, m.frequency || m.times.join(" and "), m.timing !== "any" ? m.timing : "", m.duration_days ? `for ${m.duration_days} days` : ""].filter(Boolean).join(", "));
  let s = "Draft. ";
  if (rx.findings) s += `Findings: ${rx.findings}. `;
  if (meds.length) s += meds.join(". ") + ". ";
  if (rx.tests.length) s += `Tests: ${rx.tests.join(", ")}. `;
  if (rx.advice) s += `Instructions: ${rx.advice} `;
  if (rx.follow_up_days) s += `Follow-up in ${rx.follow_up_days} days. `;
  const unsure = rx.medicines.filter(m => m.uncertain);
  if (unsure.length) s += `I'm not sure about ${unsure.map(m => m.name).join(", ")}. Please choose the right name. `;
  return s + "Review it, then say confirm, or tell me what to change.";
}
function renderRx(b) {
  const area = $("#rxArea"); if (!area) return;
  const ds = docState[b.id]; const rx = ds.rx; if (!rx) { area.innerHTML = ""; return; }
  const unsure = rx.medicines.some(m => m.uncertain);
  area.innerHTML = `<div style="margin-top:12px;display:grid;gap:10px">
    <p class="eyebrow" style="margin:0">Draft consultation notes <span class="pill warn">Not sent</span></p>
    <dl class="kv"><dt>Findings</dt><dd><input class="select" style="width:100%" data-f="findings" value="${esc(rx.findings)}" placeholder="Not said"></dd>
    <dt>Instructions</dt><dd><input class="select" style="width:100%" data-f="advice" value="${esc(rx.advice)}" placeholder="None"></dd>
    <dt>Tests</dt><dd><input class="select" style="width:100%" data-f="tests" value="${esc(rx.tests.join(", "))}" placeholder="None"></dd>
    <dt>Follow-up (days)</dt><dd><input class="select" style="width:120px" data-f="follow_up_days" inputmode="numeric" value="${esc(rx.follow_up_days ?? "")}" placeholder="—"></dd></dl>
    <p class="eyebrow" style="margin:0">Draft prescription</p>
    <div class="rx-tablewrap"><table class="rx"><thead><tr><th>Medicine</th><th>Strength</th><th>Dose</th><th>When</th><th>Food</th><th>Days</th></tr></thead><tbody>
    ${rx.medicines.map((m, i) => `<tr class="${m.uncertain ? "uncertain" : ""}"><td><input data-i="${i}" data-k="name" value="${esc(m.name)}" aria-label="Medicine name"></td><td><input data-i="${i}" data-k="strength" value="${esc(m.strength)}" aria-label="Strength"></td><td><input data-i="${i}" data-k="dose" value="${esc(m.dose)}" aria-label="Dose"></td><td><input data-i="${i}" data-k="times" value="${esc(m.times.join(", "))}" aria-label="Times: morning, afternoon, night"></td><td><input data-i="${i}" data-k="timing" value="${esc(m.timing)}" aria-label="Before or after food"></td><td><input data-i="${i}" data-k="duration_days" inputmode="numeric" value="${esc(m.duration_days ?? "")}" aria-label="Days"></td></tr>
      ${m.uncertain ? `<tr class="uncertain"><td colspan="6"><div class="alts"><strong>Not sure I heard this right.</strong> ${m.alternatives.length ? "Did you mean:" : "Please check the name."} ${m.alternatives.map(a => `<button type="button" data-alt="${i}" data-name="${esc(a)}">${esc(a)}</button>`).join("")}<button type="button" data-keep="${i}">Keep “${esc(m.name)}”</button></div></td></tr>` : ""}`).join("") || `<tr><td colspan="6" class="empty-state">No medicines heard. Dictate again.</td></tr>`}
    </tbody></table></div>
    <label class="review" for="reviewChk"><input type="checkbox" id="reviewChk" ${ds.reviewed ? "checked" : ""}><span>I have reviewed these notes and this prescription, and I approve sending them to the patient.</span></label>
    <div class="row"><button type="button" class="cta" id="confirmRx" ${unsure || !rx.medicines.length || !ds.reviewed ? "disabled" : ""}>Approve and send</button><button type="button" class="ghost" id="readRx">${IC.speaker} Read back</button><button type="button" class="ghost" id="clearRx">Start over</button>${unsure ? '<span class="pill warn">Resolve the highlighted medicine first</span>' : ""}</div>
  </div>`;
  const edited = () => { ds.reviewed = false; renderRx(b); };
  area.querySelectorAll("input[data-i]").forEach(inp => inp.addEventListener("change", () => {
    const m = rx.medicines[+inp.dataset.i], k = inp.dataset.k, v = inp.value.trim();
    if (k === "times") { const t = v.toLowerCase().split(/[,\s]+/).filter(x => TIMES[x]); m.times = t.length ? t : ["morning"]; }
    else if (k === "duration_days") m.duration_days = Number(v) || null;
    else m[k] = v;
    if (k === "name") m.uncertain = false;
    edited();
  }));
  area.querySelectorAll("input[data-f]").forEach(inp => inp.addEventListener("change", () => {
    const f = inp.dataset.f, v = inp.value.trim();
    if (f === "tests") rx.tests = v ? v.split(/\s*,\s*/).filter(Boolean) : [];
    else if (f === "follow_up_days") rx.follow_up_days = Number(v) || null;
    else rx[f] = v;
    edited();
  }));
  area.querySelectorAll("[data-alt]").forEach(btn => btn.addEventListener("click", () => { const m = rx.medicines[+btn.dataset.alt]; m.name = btn.dataset.name; m.uncertain = false; m.alternatives = []; edited(); }));
  area.querySelectorAll("[data-keep]").forEach(btn => btn.addEventListener("click", () => { const m = rx.medicines[+btn.dataset.keep]; m.uncertain = false; m.alternatives = []; edited(); }));
  $("#reviewChk").addEventListener("change", e => { ds.reviewed = e.target.checked; renderRx(b); });
  $("#confirmRx").addEventListener("click", () => confirmRx(b));
  $("#readRx").addEventListener("click", () => speak(rxReadback(rx), "en"));
  $("#clearRx").addEventListener("click", () => { docState[b.id] = { rx: null, reviewed: false }; renderBrief(); });
}
async function confirmRx(b) {
  const ds = docState[b.id]; const rx = ds && ds.rx;
  if (!rx) { toast("Dictate the consultation first."); return; }
  if (rx.medicines.some(m => m.uncertain)) { toast("Resolve the highlighted medicine name first."); speak("Please choose the right medicine name first.", "en"); return; }
  if (!rx.medicines.length) { toast("No medicines to send."); return; }
  if (!ds.reviewed) { toast("Tick the review box, or say “confirm”, to approve."); return; }
  const plan = { doctor: SPEC[b.specialty].doctor, confirmedAt: nowISO(), example: false, rx: JSON.parse(JSON.stringify(rx)), adviceT: null };
  if (rx.advice) {
    try {
      const t = await askClaude(`Translate a doctor's approved instructions for a patient in India. Keep the meaning exactly; do not add or remove anything.\nInstructions: """${rx.advice}"""\nReply with only JSON: {"hi":"simple everyday Hindi in Devanagari","rom":"the same in Roman-script Hinglish"}`);
      if (t && t.hi) plan.adviceT = { hi: t.hi, rom: t.rom || "" };
    } catch {}
  }
  S.plans[b.id] = plan;
  b.status = "prescribed";
  S.log.push({ briefId: b.id, at: nowISO(), kind: "rx", text: `Notes and prescription approved by ${plan.doctor}` });
  save();
  speak("Approved. The care plan has been sent to the patient.", "en");
  toast("Approved. The care plan is in the patient's Aftercare view.");
  ui.planId = b.id;
  renderDoctor();
}
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fourteen: 14, fifteen: 15, thirty: 30 };
const toNum = w => /^\d+$/.test(w) ? +w : (NUMW[String(w).toLowerCase()] || null);
const DAYS_RE = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|fifteen|thirty)\s+days?\b/i;
function rxLocal(text) {
  const rx = { findings: "", advice: "", tests: [], follow_up_days: null, medicines: [] };
  const sentences = text.split(/[.;\n]+/).map(s => s.trim()).filter(Boolean);
  for (const s of sentences) {
    const fu = s.match(/follow[- ]?up\s+(?:after|in)\s+(\w+)\s+(day|days|week|weeks)/i);
    if (fu) { const n = toNum(fu[1]) || 1; rx.follow_up_days = /week/i.test(fu[2]) ? n * 7 : n; continue; }
    const med = s.match(/([A-Za-z][A-Za-z+\- ]{2,}?)\s+(\d+(?:\.\d+)?\s*(?:mg|ml|mcg|g))\b/i);
    if (med) {
      const freq = /(three times|thrice|tds)/i.test(s) ? "three times a day" : /(twice|two times|bd)/i.test(s) ? "twice a day" : /(once|od|daily)/i.test(s) ? "once a day" : "";
      const times = freq.startsWith("three") ? ["morning", "afternoon", "night"] : freq.startsWith("twice") ? ["morning", "night"] : /night|raat|bedtime/i.test(s) ? ["night"] : ["morning"];
      const timing = /(after (meals|food)|khaane ke baad)/i.test(s) ? "after food" : /(before (meals|food)|empty stomach|khaane se pehle)/i.test(s) ? "before food" : "any";
      const d = s.match(DAYS_RE);
      rx.medicines.push({ name: med[1].trim(), strength: med[2].replace(/\s+/g, " "), dose: "1 tablet", frequency: freq, times, timing, duration_days: d ? toNum(d[1]) : null, uncertain: false, alternatives: [] });
      continue;
    }
    const tm = s.match(/\b(CBC|X-?ray[\w ]*|LFT|KFT|HbA1c|ECG|TSH|[\w ]+ test)\b/i);
    if (tm) { rx.tests.push(tm[0].replace(/\s*test$/i, "").trim()); continue; }
    if (!rx.findings) rx.findings = s; else rx.advice = (rx.advice ? rx.advice + " " : "") + s + ".";
  }
  return rx;
}
function correctLocal(rx, text) {
  const r = JSON.parse(JSON.stringify(rx));
  const d = text.match(DAYS_RE);
  if (d && r.medicines.length) r.medicines.forEach(m => m.duration_days = toNum(d[1]) || m.duration_days);
  if (/after (food|meals)/i.test(text)) r.medicines.forEach(m => m.timing = "after food");
  if (/before (food|meals)/i.test(text)) r.medicines.forEach(m => m.timing = "before food");
  return r;
}

/* ---------- Aftercare ---------- */
let A = { awaiting: null, missed: 0, current: null };
const AC = makeConvo($("#aConvo"), {
  inputLang: () => S.lang,
  onText: t => aAnswer(t),
  onSilence: () => AC.say(L.areYouThere)
});
function planIds() { return Object.keys(S.plans).filter(id => S.briefs.find(b => b.id === id)).sort((a, c) => S.plans[c].confirmedAt.localeCompare(S.plans[a].confirmedAt)); }
function currentPlan() { const id = ui.planId && S.plans[ui.planId] ? ui.planId : planIds()[0]; ui.planId = id; return id ? { id, plan: S.plans[id], brief: S.briefs.find(b => b.id === id) } : null; }
function doseHi(dose) {
  const d = String(dose || "").toLowerCase();
  if (/ml/.test(d)) return { hi: dose, rom: dose, en: dose };
  if (/half|1\/2|0\.5/.test(d)) return { hi: "आधी गोली", rom: "aadhi goli", en: "half a tablet" };
  if (/^2|two/.test(d)) return { hi: "दो गोली", rom: "do goli", en: "two tablets" };
  return { hi: "एक गोली", rom: "ek goli", en: "one tablet" };
}
function medLine(m) {
  const t = m.times.filter(x => TIMES[x]);
  const tHi = t.map(x => TIMES[x].hi).join(" और "), tRom = t.map(x => TIMES[x].rom).join(" aur "), tEn = t.map(x => TIMES[x].en).join(" and ");
  const food = /before/i.test(m.timing) ? { hi: "खाने से पहले", rom: "khaane se pehle", en: "before food" } : /after/i.test(m.timing) ? { hi: "खाने के बाद", rom: "khaane ke baad", en: "after food" } : null;
  const dose = doseHi(m.dose);
  const nm = [m.name, m.strength].filter(Boolean).join(" ");
  return {
    hi: `${nm}: ${tHi} ${dose.hi}${food ? ", " + food.hi : ""}${m.duration_days ? `, ${m.duration_days} दिन तक` : ""}।`,
    rom: `${nm}: ${tRom} ${dose.rom}${food ? ", " + food.rom : ""}${m.duration_days ? `, ${m.duration_days} din tak` : ""}.`,
    en: `${nm}: ${dose.en} every ${tEn}${food ? ", " + food.en : ""}${m.duration_days ? `, for ${m.duration_days} days` : ""}.`
  };
}
function followDate(plan) { return plan.rx.follow_up_days ? dateAfter(plan.confirmedAt, plan.rx.follow_up_days).toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : ""; }
function planLines(cp) {
  const { plan } = cp; const rx = plan.rx;
  const intro = { hi: `${plan.doctor} ने आपके लिए यह दवाइयाँ दी हैं।`, rom: `${plan.doctor} ne aapke liye yeh dawaiyaan di hain.`, en: `${plan.doctor} has prescribed these medicines for you.` };
  const lines = [intro, ...rx.medicines.map(medLine)];
  if (rx.advice) lines.push(plan.adviceT ? { hi: plan.adviceT.hi, rom: plan.adviceT.rom, en: rx.advice } : { hi: rx.advice, rom: "", en: rx.advice });
  if (rx.tests.length) lines.push({ hi: `जाँच: ${rx.tests.join(", ")} करवाइए।`, rom: `Jaanch: ${rx.tests.join(", ")} karvaiye.`, en: `Tests to get done: ${rx.tests.join(", ")}.` });
  if (rx.follow_up_days) { const d = followDate(plan); lines.push({ hi: `${d} को डॉक्टर को फिर दिखाइए।`, rom: `${d} ko doctor ko phir dikhaiye.`, en: `See the doctor again on ${d}.` }); }
  return lines;
}
const joinLines = ls => ({ hi: ls.map(l => l.hi).join(" "), rom: ls.map(l => l.rom).join(" "), en: ls.map(l => l.en).join(" ") });
function schedule(rx) { const order = ["morning", "afternoon", "night"]; const out = []; order.forEach(t => rx.medicines.forEach(m => { if (m.times.includes(t)) out.push({ med: m, time: t }); })); return out; }
function aChips() {
  AC.chips([
    { label: { hi: "मेरी दवाई सुनाओ", en: "Play my medicines" }, action: () => { AC.add("user", pick({ hi: "मेरी दवाई सुनाओ", en: "Play my medicines" })); playPlan(); } },
    { label: { hi: "दवाई का रिमाइंडर", en: "Medicine reminder" }, sim: true, action: () => reminder() },
    { label: { hi: "जाँच / फ़ॉलो-अप रिमाइंडर", en: "Test / follow-up reminder" }, sim: true, action: () => careReminder() },
    { label: { hi: "हाल-चाल", en: "Daily check-in" }, sim: true, action: () => checkin() },
    { label: "Agli goli kab leni hai?", value: "Agli goli kab leni hai?", try: true }
  ]);
}
function startAftercare(speakIt) {
  const cp = currentPlan();
  AC.msgs.innerHTML = ""; A = { awaiting: null, missed: 0, current: null };
  if (!cp) { AC.add("sys", "No care plan yet. Approve a prescription in the Doctor view first."); AC.chips([{ label: "Go to Doctor view", action: () => setTab("doctor") }]); return; }
  const first = (cp.brief.profile.name || "").split(" ")[0];
  AC.say(L.afterHello(first || (S.lang === "hi" ? "जी" : "there")), { speakIt });
  aChips();
}
function playPlan() { const cp = currentPlan(); if (!cp) return; AC.say(joinLines(planLines(cp))); }
function reminder(again) {
  const cp = currentPlan(); if (!cp) return;
  const sch = schedule(cp.plan.rx); if (!sch.length) return;
  const ptr = S.remPtr[cp.id] || 0;
  const item = again && A.current ? A.current : sch[ptr % sch.length];
  if (!again) { S.remPtr[cp.id] = ptr + 1; A.missed = 0; save(); }
  A.current = item; A.awaiting = "reminder";
  const nm = [item.med.name, item.med.strength].filter(Boolean).join(" ");
  const T = TIMES[item.time];
  AC.add("sys", `Simulated ${T.en} notification`);
  AC.say({ hi: `${T.hi} की दवाई का समय हो गया: ${nm}। क्या आपने ले ली?`, rom: `${T.rom} ki dawai ka time ho gaya: ${nm}. Kya aapne le li?`, en: `Time for your ${T.en} medicine: ${nm}. Have you taken it?` });
  AC.chips([{ label: { hi: "ले ली", en: "Taken" }, value: S.lang === "hi" ? "ले ली" : "Taken" }, { label: { hi: "नहीं ली", en: "Not taken" }, value: S.lang === "hi" ? "नहीं ली" : "Not taken" }]);
  renderPlan();
}
function careReminder() {
  const cp = currentPlan(); if (!cp) return;
  const rx = cp.plan.rx;
  if (rx.tests.length && S.tests[cp.id] !== "done") {
    A.awaiting = "test";
    AC.add("sys", "Simulated test reminder");
    const t = rx.tests.join(", ");
    AC.say({ hi: `याद दिलाना था: डॉक्टर ने ${t} करवाने को कहा है। क्या हो गया?`, rom: `Yaad dilaana tha: doctor ne ${t} karvaane ko kaha hai. Kya ho gaya?`, en: `A reminder: your doctor asked you to get ${t} done. Is it done?` });
    AC.chips([{ label: { hi: "हो गया", en: "Done" }, value: S.lang === "hi" ? "हो गया" : "Done" }, { label: { hi: "अभी नहीं", en: "Not yet" }, value: S.lang === "hi" ? "अभी नहीं" : "Not yet" }]);
    return;
  }
  if (rx.follow_up_days) {
    const d = followDate(cp.plan);
    AC.add("sys", "Simulated follow-up reminder");
    AC.say({ hi: `आपकी अगली मुलाक़ात ${d} को ${cp.plan.doctor} के साथ है।`, rom: `Aapki agli mulaqaat ${d} ko ${cp.plan.doctor} ke saath hai.`, en: `Your next visit is on ${d} with ${cp.plan.doctor}.` });
    aChips(); return;
  }
  AC.add("sys", "No tests or follow-up in this plan.");
}
function checkin() { A.awaiting = "checkin"; AC.say(L.checkin); AC.chips([{ label: "Ab theek hoon", value: "Ab theek hoon", try: true }, { label: "Bukhar abhi bhi hai", value: "Bukhar abhi bhi hai", try: true }]); }
function logEvt(kind, text, extra = {}) { const cp = currentPlan(); if (!cp) return; S.log.push(Object.assign({ briefId: cp.id, at: nowISO(), kind, text }, extra)); save(); renderPlan(); }
async function aAnswer(text) {
  const cp = currentPlan(); if (!cp) return;
  if (A.awaiting === "reminder") {
    const nm = [A.current.med.name, A.current.med.strength].filter(Boolean).join(" ");
    const took = /(ले ली|ले लिया|le li|le liya|taken|took|kha li|खा ली|haan|हाँ|yes)/i.test(text) && !/(नहीं|nahi|not|no\b)/i.test(text);
    A.awaiting = null;
    if (took) { logEvt("dose", `Took ${nm} (${A.current.time})`, { self: true, status: "taken" }); AC.say(L.taken); aChips(); }
    else {
      A.missed += 1;
      if (A.missed === 1) { logEvt("dose", `Missed ${nm} (${A.current.time}); reminder again in 30 min`, { self: true, status: "missed" }); AC.say(L.missed1); AC.chips([{ label: { hi: "30 मिनट बाद", en: "30 minutes later" }, sim: true, action: () => reminder(true) }]); }
      else { logEvt("alert", `Missed ${nm} twice; family member alerted (simulated)`); AC.say(L.missed2); aChips(); }
    }
    return;
  }
  if (A.awaiting === "test") {
    A.awaiting = null;
    const done = /(हो गया|ho gaya|done|kar liya|करवा लिया|karva liya|haan|हाँ|yes)/i.test(text) && !/(नहीं|nahi|not|no\b)/i.test(text);
    if (done) { S.tests[cp.id] = "done"; logEvt("test", `Test done: ${cp.plan.rx.tests.join(", ")}`, { self: true, status: "done" }); AC.say(L.testDone); }
    else { logEvt("test", `Test not done yet: ${cp.plan.rx.tests.join(", ")}`, { self: true, status: "pending" }); AC.say(L.testLater); }
    aChips(); return;
  }
  if (A.awaiting === "checkin") { A.awaiting = null; logEvt("checkin", `Check-in: “${text}”`, { self: true }); AC.say(L.checkinThanks); aChips(); return; }
  if (/(दवाई सुनाओ|dawai sunao|dawaai sunao|my medicines|play my|meri dawai)/i.test(text)) { playPlan(); aChips(); return; }
  const done = AC.thinking("Checking your care plan");
  let r;
  try {
    r = await askClaude(`You answer a patient's question for SunoRx using ONLY their doctor-approved care plan below. Never diagnose, never suggest new medicines, and never change a dose, time or duration.\nCare plan: ${JSON.stringify(cp.plan.rx)}\nDoctor: ${cp.plan.doctor}. Approved: ${new Date(cp.plan.confirmedAt).toDateString()}. Follow-up date: ${followDate(cp.plan) || "none"}. Current time: ${new Date().toLocaleString("en-IN")}. Morning dose is around 9 am, afternoon 2 pm, night 9 pm.\nThe patient asked, in Hindi, English or Hinglish: """${text}"""\nReply with only JSON: {"in_plan":true,"urgent":false,"answer_hi":"","answer_rom":"","answer_en":""}\nin_plan is true only if the care plan itself answers the question (which medicine, when, how many, before or after food, for how many days, which test, when to return). Anything else, including side effects, skipping or changing medicines, is in_plan false. urgent is true if they describe chest pain, breathing trouble, fainting, heavy bleeding or a severe reaction. When in_plan is false, leave the answers empty. Answers: simple everyday Hindi in Devanagari, under 25 words, using आप; the same in Roman-script Hinglish; and in English.`);
  } catch { r = answerLocal(cp, text); }
  done();
  if (r && r.urgent) { AC.say(L.emergency); logEvt("alert", `Urgent message: “${text}”`); }
  else if (r && r.in_plan && r.answer_en) AC.say({ hi: r.answer_hi || r.answer_en, rom: r.answer_rom || "", en: r.answer_en });
  else { AC.say(L.forward); logEvt("question", `Asked: “${text}”`); }
  aChips();
}
function answerLocal(cp, text) {
  if (/(seene|सीने|chest|saans|साँस|behosh|बेहोश|faint|bleed)/i.test(text)) return { urgent: true };
  if (/(agli|अगली|next|kab|कब|when)/i.test(text)) {
    const h = new Date().getHours(); const nextT = h < 9 ? "morning" : h < 14 ? "afternoon" : h < 21 ? "night" : "morning";
    const order = ["morning", "afternoon", "night"]; const sch = schedule(cp.plan.rx);
    let item = null; for (let k = 0; k < 3 && !item; k++) { const t = order[(order.indexOf(nextT) + k) % 3]; item = sch.find(s => s.time === t); }
    if (item) { const T = TIMES[item.time]; const nm = [item.med.name, item.med.strength].filter(Boolean).join(" "); return { in_plan: true, answer_hi: `अगली दवाई ${T.hi} को लेनी है: ${nm}।`, answer_rom: `Agli dawai ${T.rom} ko leni hai: ${nm}.`, answer_en: `Your next medicine is in the ${T.en}: ${nm}.` }; }
  }
  return { in_plan: false };
}
function renderPlanSelect() {
  const sel = $("#planSelect"); const ids = planIds();
  sel.innerHTML = ids.map(id => { const b = S.briefs.find(x => x.id === id); return `<option value="${id}">${esc(b.profile.name)} · ${fmtDate(S.plans[id].confirmedAt)}${S.plans[id].example ? " (example)" : ""}</option>`; }).join("") || `<option value="">No plans yet</option>`;
  const cp = currentPlan(); if (cp) sel.value = cp.id;
}
function renderPlan() {
  const pane = $("#planPane"); const cp = currentPlan();
  if (!cp) { pane.innerHTML = `<div class="screen-title"><h2>Care plan</h2></div><p class="empty-state">No care plan yet. In the Doctor view, dictate a consultation and approve it. It appears here, spoken and written.</p>`; return; }
  const { plan, brief } = cp; const rx = plan.rx;
  const logs = S.log.filter(l => l.briefId === cp.id && l.kind !== "rx").sort((a, c) => c.at.localeCompare(a.at)).slice(0, 8);
  const testState = S.tests[cp.id] === "done" ? '<span class="pill ok">Done</span>' : '<span class="pill warn">Pending</span>';
  pane.innerHTML = `<div class="screen-title"><h2>Care plan</h2>${plan.example ? '<span class="pill ex">Example</span>' : '<span class="pill ok">Doctor-approved</span>'}</div>
    <div class="box soft"><dl class="kv"><dt>Patient</dt><dd>${esc(brief.profile.name)}</dd><dt>Doctor</dt><dd>${esc(plan.doctor)}</dd><dt>Approved</dt><dd>${fmtWhen(plan.confirmedAt)}</dd></dl>
    <div class="row" style="margin-top:10px"><button type="button" class="cta" id="playAll">${IC.play.replace("<svg", '<svg style="width:16px;height:16px;vertical-align:-3px"')} ${S.lang === "hi" ? "पूरा प्लान सुनें" : "Play full plan"}</button></div></div>
    <div class="medcards">${rx.medicines.map((m, i) => { const l = medLine(m); return `<div class="med"><div class="pillicon">${IC.pill}</div><div style="min-width:0"><h4>${esc([m.name, m.strength].filter(Boolean).join(" "))}</h4><p class="say">${esc(S.lang === "hi" ? l.hi : l.en)}</p>${S.lang === "hi" ? `<p class="sayrom">${esc(l.rom)}</p>` : ""}<div class="times">${["morning", "afternoon", "night"].map(t => `<span class="time ${m.times.includes(t) ? "on" : ""}">${IC[TIMES[t].icon]}${S.lang === "hi" ? TIMES[t].hi : TIMES[t].label}</span>`).join("")}</div></div><button type="button" class="play" data-med="${i}" aria-label="Play ${esc(m.name)}">${IC.play}</button></div>`; }).join("")}</div>
    ${rx.advice ? `<div class="box"><h3>${S.lang === "hi" ? "डॉक्टर की सलाह" : "Doctor's instructions"}</h3><p style="margin:0">${esc(S.lang === "hi" && plan.adviceT ? plan.adviceT.hi : rx.advice)}</p>${S.lang === "hi" && plan.adviceT && plan.adviceT.rom ? `<p class="sayrom" style="margin:2px 0 0;color:var(--muted);font-size:13px">${esc(plan.adviceT.rom)}</p>` : ""}</div>` : ""}
    ${rx.tests.length || rx.follow_up_days ? `<div class="box"><h3>Next steps</h3><dl class="kv">${rx.tests.length ? `<dt>Tests</dt><dd>${esc(rx.tests.join(", "))} ${testState}</dd>` : ""}${rx.follow_up_days ? `<dt>Follow-up</dt><dd>${esc(followDate(plan))}</dd>` : ""}</dl></div>` : ""}
    <div class="box"><h3>Adherence log <span class="pill self">Self-reported</span></h3><p class="adaptive-note">What the patient said, not verified intake.</p>${logs.length ? `<ul class="timeline">${logs.map(u => `<li><time>${fmtWhen(u.at)}</time><span>${u.kind === "alert" ? '<span class="pill danger">Alert</span> ' : u.kind === "question" ? '<span class="pill warn">To doctor</span> ' : ""}${esc(u.text)}</span></li>`).join("")}</ul>` : `<p class="empty-state" style="margin:0">Doses marked “taken” or “missed” show here.</p>`}</div>`;
  $("#playAll").addEventListener("click", () => playPlan());
  pane.querySelectorAll("[data-med]").forEach(b => b.addEventListener("click", () => speak(medLine(rx.medicines[+b.dataset.med]))));
}
$("#planSelect").addEventListener("change", e => { ui.planId = e.target.value; startAftercare(false); renderPlan(); });

/* ---------- Shell ---------- */
function renderStepper() {
  const cur = ui.tab === "patient" ? (I ? (I.briefConfirmed ? 4 : I.stage) : 1) : ui.tab === "doctor" ? 4 : 5;
  [...$("#stepper").children].forEach((li, i) => { li.classList.toggle("done", i + 1 < cur); li.classList.toggle("now", i + 1 === cur); li.setAttribute("aria-current", i + 1 === cur ? "step" : "false"); });
}
function setTab(t) {
  ui.tab = t;
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
  ["patient", "doctor", "after"].forEach(k => $("#panel-" + k).hidden = k !== t);
  if (caps.dict && caps.dict.active()) caps.dict.stop().catch(() => {});
  stopSpeaking();
  if (t === "doctor") renderDoctor();
  if (t === "after") { renderPlanSelect(); startAftercare(false); renderPlan(); }
  renderStepper();
  try { localStorage.setItem(KEY + "-tab", t); } catch {}
}
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
function setLang(l) {
  S.lang = l; save();
  $("#langHi").setAttribute("aria-pressed", String(l === "hi")); $("#langEn").setAttribute("aria-pressed", String(l === "en"));
  document.querySelectorAll(".msg.app").forEach(fillBubble);
  P.relabelChips(); AC.relabelChips();
  $("#pInput").placeholder = l === "hi" ? "या अपना जवाब लिखिए" : "Or type your answer";
  $("#aInput").placeholder = l === "hi" ? "अपनी दवाई के बारे में पूछिए" : "Ask about your medicines";
  renderPScreen(); if (ui.tab === "after") renderPlan();
}
$("#langHi").addEventListener("click", () => setLang("hi"));
$("#langEn").addEventListener("click", () => setLang("en"));
function renderSound() { const b = $("#soundBtn"); b.setAttribute("aria-pressed", String(ui.soundOn)); b.innerHTML = (ui.soundOn ? IC.speaker : IC.mute) + (ui.soundOn ? " Voice on" : " Voice off"); }
$("#soundBtn").addEventListener("click", () => { ui.soundOn = !ui.soundOn; if (!ui.soundOn) stopSpeaking(); renderSound(); });
let resetArmed = false;
$("#resetBtn").addEventListener("click", (e) => {
  const b = e.currentTarget;
  if (!resetArmed) { resetArmed = true; b.textContent = "Tap again to reset"; b.classList.add("warn"); setTimeout(() => { resetArmed = false; b.textContent = "Reset demo"; b.classList.remove("warn"); }, 3500); return; }
  resetArmed = false; b.textContent = "Reset demo"; b.classList.remove("warn");
  const lang = S.lang; S = seedState(); S.lang = lang; save();
  fetch("api/reset", { method: "POST" }).catch(() => {}).then(() => pushState());
  for (const k in docState) delete docState[k];
  ui.selected = null; ui.planId = null;
  startIntake(false); renderQueueBadge(); setTab("patient"); toast("Demo reset to the starting example data.");
});

/* ---------- Boot ---------- */
async function boot() {
  renderSound();
  renderCaps();
  await pullState(true);
  setLang(S.lang);
  startIntake(false);
  renderQueueBadge();
  let startTab = "patient"; try { startTab = localStorage.getItem(KEY + "-tab") || "patient"; } catch {}
  setTab(["patient", "doctor", "after"].includes(startTab) ? startTab : "patient");
  initCaps();
  setInterval(() => pullState(false), 4000);
}
boot();
})();
