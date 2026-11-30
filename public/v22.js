// SunoRx V2.2 controlled engine demo (browser side).
// The browser only names an action and sends what the patient said or tapped.
// Every decision (safety, next question, summary checks) comes from the V2.2 engine
// via the Node server. There are no local fallback rules on this page: if the engine
// is unavailable, the page says so and stops.
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k.nodeType ? k : String(k));
    return n;
  }

  // Append children, skipping null/false (native append would print "null").
  function put(parent, ...kids) { for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) parent.append(k); return parent; }

  const LANG_NAME = { en: "English", hi: "हिन्दी", hinglish: "Hinglish" };
  const RESULT = {
    emergency: { cls: "emergency", title: "Emergency — get help now" },
    immediate_in_person_review: { cls: "urgent", title: "Urgent — see a doctor in person now" },
    prompt_clinician_review: { cls: "urgent", title: "See a clinician soon" },
    manual_review: { cls: "", title: "A clinician needs to look at this" },
    unscripted: { cls: "", title: "Not processed — not the scripted answer" },
    permission_required: { cls: "", title: "Permission needed" }
  };

  let lang = "en";
  let sound = true;
  let engineOK = false;
  let home = null;
  let session = null;
  let busy = false;
  let lastSpokenKey = "";
  let doctorSeen = null;
  const dict = window.SunoVoice ? SunoVoice.dictation() : null;

  /* ---------- server ---------- */
  async function api(method, name, body) {
    let res, data;
    try {
      res = await fetch("/api/v22/" + name, {
        method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined
      });
      data = await res.json().catch(() => ({}));
    } catch {
      setEngine(false, "Cannot reach the SunoRx server.");
      return null;
    }
    if (res.ok) return data;
    if (res.status === 409) { toast(friendly(data.reason)); return null; }
    if (res.status === 503 || res.status === 500) {
      setEngine(false, (data.reason || "The engine stopped.") + " Nothing more is processed until you press Reset demo.");
      return null;
    }
    toast("Request refused: " + (data.error || res.status));
    return null;
  }

  function friendly(reason) {
    const r = String(reason || "");
    if (/unscanned/.test(r)) return "Blocked: the X-ray has not been scanned yet, so it cannot go into the summary. Remove it to continue.";
    if (/stale|regenerate/.test(r)) return "That summary version is out of date. Prepare a fresh summary and review it again.";
    if (/confirmed version/.test(r)) return "Share is only possible after you confirm this exact summary.";
    if (/explicit confirmation/.test(r)) return "This version cannot be confirmed now. Prepare a fresh summary.";
    return "Not allowed here: " + r;
  }

  function setEngine(ok, msg) {
    engineOK = ok;
    const bar = $("#engineBar");
    bar.textContent = msg;
    bar.classList.toggle("bad", !ok);
    renderConsult();
  }

  /* ---------- voice ---------- */
  function ttsLang(l) { return l === "hi" ? "hi-IN" : "en-IN"; }
  function speak(text, l) {
    if (!sound || !text || !("speechSynthesis" in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = ttsLang(l || lang);
      const v = window.SunoVoice && SunoVoice.pickVoice ? SunoVoice.pickVoice(l === "hi" ? "hi" : "en") : null;
      if (v) u.voice = v;
      u.rate = 0.92;
      speechSynthesis.speak(u);
    } catch {}
  }
  function stopSpeaking() { try { window.speechSynthesis && speechSynthesis.cancel(); } catch {} }

  let listening = null;
  // Listen once; send only the first final transcript (no interim results are ever sent).
  function listenOnce(button, heardEl, onText) {
    if (!dict) { toast("Voice input needs Chrome or Edge on http://localhost. You can type instead."); return; }
    if (listening) { dict.stop(); return; }
    stopSpeaking(); // never listen while we are talking (avoids echo)
    let sent = false;
    listening = { button };
    button.classList.add("listening");
    heardEl.hidden = false; heardEl.textContent = "Listening…";
    const done = () => { listening = null; button.classList.remove("listening"); };
    dict._partial = ({ text }) => { if (!sent && text) heardEl.textContent = "Hearing: " + text; };
    dict._final = ({ text }) => {
      if (sent) return;
      const t = String(text || "").trim();
      if (!t) return;
      sent = true; heardEl.textContent = "Heard: " + t;
      dict.stop(); done(); onText(t);
    };
    dict._state = ({ state, reason }) => {
      if (state !== "idle") return;
      done();
      if (!sent) heardEl.textContent = reason === "not_granted" ? "Microphone permission was refused. You can type instead." : "Didn't catch that. Tap the mic and try again, or type.";
    };
    dict.start({ language: lang === "hi" ? "hi" : "en" }).catch(() => { done(); heardEl.textContent = "Microphone unavailable. You can type instead."; });
  }
  if (dict) {
    dict.onPartial((e) => dict._partial && dict._partial(e));
    dict.onFinal((e) => dict._final && dict._final(e));
    dict.onState((e) => dict._state && dict._state(e));
  }

  /* ---------- UI helpers ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5200);
  }

  function resultCard(r) {
    const meta = RESULT[r.action] || { cls: "", title: r.action };
    return el("div", { class: "result " + meta.cls, role: "alert" },
      el("h3", {}, meta.title),
      r.message ? el("p", {}, r.message) : null,
      r.action === "emergency" ? el("p", {}, el("strong", {}, "This demo has not called anyone. In a real emergency, call 112 yourself.")) : null,
      el("p", { class: "small" },
        (r.rule_ids && r.rule_ids.length ? "Rules: " + r.rule_ids.join(", ") + " · " : "") + (r.reason || "") + " · clinical clearance: never given by this app"));
  }

  async function run(fn) {
    if (busy) return; busy = true;
    document.body.style.cursor = "progress";
    try { await fn(); } finally { busy = false; document.body.style.cursor = ""; }
  }

  /* ---------- patient: scripted consultation ---------- */
  async function loadHome() {
    const st = await fetch("/api/v22/status").then((r) => r.json()).catch(() => null);
    if (!st || st.status !== "ready") {
      setEngine(false, st ? st.message || "Engine unavailable." : "Cannot reach the SunoRx server.");
      return;
    }
    const i = st.info || {};
    setEngine(true, `Engine ready · release ${i.release} · ${i.phase} · ${i.questions} questions · ${i.rules} rules · fictional controlled demo`);
    home = await api("GET", "home");
    session = home ? home.session : null;
    if (session && session.open) { lang = session.language; syncLang(); }
    renderConsult();
  }

  function renderConsult() {
    const body = $("#consultBody");
    if (!body) return;
    body.replaceChildren();
    if (!engineOK) {
      put(body, el("p", { class: "hint" }, "The V2.2 engine is not running, so this page will not continue on its own rules. Press Reset demo, or see the README (Python 3.10+ and jsonschema are needed). The classic demo still works."));
      return;
    }
    if (!session || !session.open) return renderProfiles(body);
    renderSession(body);
  }

  function renderProfiles(body) {
    if (!home) return;
    const g = home.greeting || {};
    put(body, 
      el("p", { class: "greet" }, g.kind === "personalized" ? `Namaste, ${g.name}` : "Namaste"),
      el("p", { class: "hint" }, "Simulated greeting for the fictional demo account. SunoRx does not recognise voices."),
      el("p", { class: "eyebrow" }, "Who is this visit for?"),
      el("div", { class: "profiles" }, home.profiles.map((p) =>
        el("button", {
          type: "button", class: "profile", disabled: !p.scripted,
          onclick: () => run(async () => {
            const s = await api("POST", "open", { patient_id: p.patient_id, lang });
            if (s) { session = s; renderConsult(); speakLast(true); }
          })
        },
        el("span", {}, el("b", {}, p.display_label), " ", el("span", { class: "hint" }, "(" + p.relationship + ")")),
        el("span", { class: "pill " + (p.scripted ? "accent" : "") }, p.scripted || "Not scripted in this demo")))),
      el("p", { class: "hint" }, home.not_listed_note)
    );
  }

  function phasePill(s) {
    const map = { complaint: ["accent", "Listening"], asking: ["accent", "Questions"], summary: ["ok", "Review summary"], handover: ["danger", "Handed over"] };
    const [c, t] = map[s.phase] || ["", s.phase];
    return el("span", { class: "pill " + c }, t);
  }

  function renderSession(body) {
    const s = session;
    const route = s.last && s.last.route && s.last.route.specialty;
    put(body, el("div", { class: "row" },
      el("strong", {}, s.patient_label), phasePill(s), el("span", { class: "pill" }, LANG_NAME[s.language]),
      route ? el("span", { class: "routeline" }, "Route: " + route + " · " + (s.last.route.active_modules || []).join(", ")) : null,
      el("span", { class: "routeline" }, s.questions_asked + " engine questions so far")));

    const msgs = el("div", { class: "msgs", "aria-live": "polite" });
    for (const m of s.log) {
      const who = m.role === "patient" ? "user" : (m.kind === "handover" || m.kind === "unscripted" || m.kind === "note" || m.kind === "shared" || m.kind === "summary_ready" ? "sys" : "app");
      const tag = m.role === "patient"
        ? ({ voice: "spoken", typed: "typed", script: "scripted answer (fixture)", voice_correction: "spoken correction", typed_correction: "typed correction", script_correction: "scripted correction", spoken: "spoken", spoken_unscripted: "spoken · not processed", confirm: "deliberate tap" }[m.kind] || m.kind)
        : (m.question_id ? "engine · " + m.question_id : "");
      put(msgs, el("div", { class: "msg " + who + (m.kind === "handover" ? " alert" : "") },
        el("div", { class: "bubble" }, el("p", { class: who === "app" ? "main" : "" }, m.text), tag ? el("span", { class: "tag" }, tag) : null)));
    }
    put(body, msgs);
    requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });

    if (s.phase === "complaint" || s.phase === "asking") put(body, answerBox(s));
    else if (s.phase === "handover") put(body, handoverBox(s));
    else if (s.phase === "summary") put(body, summaryBox(s));
  }

  function answerBox(s) {
    const heard = el("div", { class: "heard", hidden: true });
    const mic = el("button", { type: "button", class: "mic", "aria-label": "Speak your answer" }, "🎙");
    const send = (source, text, op) => run(async () => {
      const r = await api("POST", op || "answer", { source, text });
      if (r) { session = r; renderConsult(); speakLast(); }
    });
    mic.addEventListener("click", () => listenOnce(mic, heard, (t) => send("voice", t)));
    const input = el("input", { maxlength: 500, placeholder: "…or type the answer", autocomplete: "off" });
    const form = el("form", { class: "row typed", onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t) send("typed", t); } },
      el("div", { class: "grow" }, input), el("button", { class: "cta secondary", type: "submit" }, "Send"));

    const box = el("div", { class: "answerbox" },
      s.last && s.last.action === "unscripted" ? resultCard(s.last) : null,
      el("div", { class: "script" },
        el("p", { class: "eyebrow" }, "Scripted answer for this demo (authored fixture)"),
        el("q", {}, s.expected_answer)),
      el("div", { class: "row" }, mic,
        el("span", { class: "grow hint" }, "Tap the mic and say the scripted answer. Anything you say is screened for warning signs first."),
        el("button", { type: "button", class: "cta", onclick: () => send("script") }, "Use scripted answer")),
      heard, form,
      el("div", { class: "row" },
        s.can_correct_onset ? el("button", { type: "button", class: "cta secondary", title: "Scripted correction: the fever actually began 5 days ago", onclick: () => send("script", undefined, "correct-onset") }, "Correct: fever began 5 days ago") : null,
        el("button", { type: "button", class: "ghost", onclick: () => run(async () => { const r = await api("POST", "replay", {}); if (r) { session = r; renderConsult(); toast("Replayed the remaining scripted answers (recorded fixture)."); } }) }, "Replay the rest of the script ⏩")),
      el("p", { class: "hint" }, "Only the authored answer is accepted. The engine still screens it, picks the next question and checks the summary; the fixture stands in for the AI extractor and the clinical reviewer."));
    return box;
  }

  function handoverBox(s) {
    return el("div", { class: "answerbox" },
      resultCard(s.last || { action: "manual_review" }),
      el("p", { class: "hint" }, "Routine questions have stopped for this visit and will not restart. A new visit needs Reset demo."),
      el("div", { class: "row" }, el("button", { type: "button", class: "cta secondary", onclick: () => speak((s.last || {}).message, s.language) }, "Read it again")));
  }

  function summaryBox(s) {
    const box = el("div", { class: "answerbox" });
    put(box, el("p", { class: "eyebrow" }, "Reports (fictional files — names only, nothing is uploaded)"));
    for (const a of s.attachments) {
      put(box, el("div", { class: "att" },
        el("span", {}, a.label, " ", el("span", { class: "pill " + (a.scan_status === "clean" ? "ok" : "warn") }, a.scan_status === "clean" ? "scanned" : "scan pending")),
        el("button", { type: "button", class: "ghost", onclick: () => run(async () => { const r = await api("POST", "remove-attachment", { attachment_id: a.attachment_id }); if (r) { session = r; renderConsult(); } }) }, "Remove")));
    }
    const has = (f) => s.attachments.some((a) => a.label.toLowerCase().includes(f));
    put(box, el("div", { class: "row" },
      !has("blood") ? el("button", { type: "button", class: "ghost", onclick: () => attach("cbc") }, "+ Attach blood test (fictional)") : null,
      !has("x-ray") ? el("button", { type: "button", class: "ghost", onclick: () => attach("xray") }, "+ Attach X-ray photo (scan pending)") : null));

    const p = s.preview;
    if (!p || p.state === "stale" || p.state === "correction_requested") {
      if (p && p.state === "stale") put(box, el("p", { class: "bad-text" }, "Your earlier summary is out of date because something changed. Prepare it again."));
      if (p && p.state === "correction_requested") put(box, el("p", { class: "hint" }, "Correction requested. In this demo, prepare a fresh version to review; the old version can no longer be confirmed or shared."));
      put(box, el("button", { type: "button", class: "cta", onclick: () => run(async () => { const r = await api("POST", "preview", {}); if (r) { session = r; renderConsult(); } }) }, "Prepare my summary for review"));
      return box;
    }
    const items = p.payload.items;
    put(box, 
      el("p", { class: "eyebrow" }, "Your summary — exactly what the doctor will see"),
      el("ol", { class: "summary-items" }, items.map((i) => el("li", {}, i.text_en))),
      p.payload.attachments.length ? el("p", { class: "hint" }, "Attached: " + p.payload.attachments.map((a) => a.category.replace("_", " ")).join(", ")) : null,
      el("p", { class: "hint" }, p.payload.notice),
      el("p", {}, "Version fingerprint (SHA-256): ", el("span", { class: "hash", title: p.sha256 }, p.sha256)),
      el("p", { class: "state-line" }, p.state === "confirmed" ? (s.shared ? "✓ Confirmed and shared with the demo doctor screen" : "✓ Confirmed by you") : "Waiting for your review"));
    const row = el("div", { class: "row" },
      el("button", { type: "button", class: "ghost", onclick: () => speak(items.map((i) => i.text_en).join(" "), "en") }, "Read it to me"));
    if (p.state === "awaiting_confirmation") {
      put(row, 
        el("button", { type: "button", class: "ghost", onclick: () => run(async () => { const r = await api("POST", "request-correction", { sha256: p.sha256 }); if (r) { session = r; renderConsult(); } }) }, "Something is wrong"),
        el("button", { type: "button", class: "cta", onclick: () => run(async () => { const r = await api("POST", "confirm", { sha256: p.sha256 }); if (r) { session = r; renderConsult(); toast("Confirmed. Nothing is shared until you choose to share."); } }) }, "Confirm this version"));
    }
    if (p.state === "confirmed" && !s.shared) {
      put(row, el("button", { type: "button", class: "cta", onclick: () => run(async () => { const r = await api("POST", "share", { sha256: p.sha256 }); if (r) { session = r; renderConsult(); toast("Shared with the doctor screen on this computer. Nothing was sent anywhere else."); } }) }, "Share with my doctor"));
    }
    put(box, row,
      el("p", { class: "hint" }, "The summary text is English and its wording is approved by an authored fixture, not by a clinician."));
    return box;
  }

  function attach(file) {
    run(async () => { const r = await api("POST", "attach", { file }); if (r) { session = r; renderConsult(); } });
  }

  function speakLast(force) {
    const s = session;
    if (!s || !s.open) return;
    const m = [...s.log].reverse().find((x) => x.role === "sunorx");
    if (!m) return;
    const key = s.log.length + "|" + m.text;
    if (!force && key === lastSpokenKey) return;
    lastSpokenKey = key;
    speak(m.text, m.kind === "question" ? s.language : (m.kind === "handover" ? s.language : "en"));
  }

  /* ---------- live safety probe ---------- */
  async function probe(text) {
    const out = $("#probeResult");
    out.replaceChildren(el("p", { class: "hint dots" }, "Screening"));
    const r = await api("POST", "probe", { text, lang });
    out.replaceChildren();
    if (!r) return;
    put(out, resultCard(r));
    speak(r.message, lang);
  }
  $("#probeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = $("#probeText").value.trim();
    if (t) run(() => probe(t));
  });
  $("#probeMic").addEventListener("click", () => listenOnce($("#probeMic"), $("#probeHeard"), (t) => { $("#probeText").value = t; run(() => probe(t)); }));

  /* ---------- doctor ---------- */
  async function loadDoctor() {
    const d = await fetch("/api/v22/doctor").then((r) => r.ok ? r.json() : null).catch(() => null);
    const body = $("#doctorBody");
    if (!d) return;
    const key = d.published ? d.sha256 + d.current : "none";
    $("#docBadge").hidden = !(d.published && d.current && doctorSeen !== d.sha256);
    if (body.dataset.key === key) return;
    body.dataset.key = key;
    body.replaceChildren();
    if (!d.published) {
      put(body, el("p", { class: "hint" }, "Nothing shared yet. The patient must review, confirm and then choose to share."));
      return;
    }
    const p = d.payload;
    put(body, 
      el("div", { class: "row" }, el("strong", {}, "Pre-consultation summary · " + d.patient_label + " (fictional)"),
        d.current ? el("span", { class: "pill ok" }, "current") : el("span", { class: "pill danger" }, "out of date")),
      !d.current ? el("p", { class: "bad-text" }, "The patient changed something after sharing, so this version is no longer current. Do not rely on it; ask for a fresh share.") : null,
      el("ol", { class: "summary-items" }, p.items.map((i) => el("li", {}, i.text_en, " ", el("span", { class: "pill" }, i.status === "reported" ? "patient-reported" : i.status.replace(/_/g, " "))))),
      p.attachments.length ? el("div", {}, el("p", { class: "eyebrow" }, "Patient-attached (unverified)"),
        ...p.attachments.map((a) => el("div", { class: "att" }, a.category.replace("_", " ") + (a.reported_date ? " · " + a.reported_date : ""), el("span", { class: "hash" }, a.sha256.slice(0, 12))))) : null,
      el("p", { class: "hint" }, p.notice + " Clinical assessment: none."),
      el("p", {}, "Fingerprint: ", el("span", { class: "hash" }, d.sha256), " ",
        d.hash_matches ? el("span", { class: "ok-text" }, "✓ matches the version the patient confirmed") : el("span", { class: "bad-text" }, "✗ fingerprint mismatch")),
      el("p", { class: "hint" }, "Shared at " + new Date(d.published_at).toLocaleTimeString() + " · delivery: " + d.delivery_status));
  }

  /* ---------- chrome ---------- */
  function syncLang() {
    document.querySelectorAll(".seg [data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  }
  document.querySelectorAll(".seg [data-lang]").forEach((b) => b.addEventListener("click", () => run(async () => {
    lang = b.dataset.lang; syncLang();
    if (session && session.open && session.phase !== "handover") {
      const r = await api("POST", "language", { lang });
      if (r) { session = r; renderConsult(); speakLast(true); }
    }
  })));
  $("#soundBtn").addEventListener("click", () => {
    sound = !sound; if (!sound) stopSpeaking();
    $("#soundBtn").setAttribute("aria-pressed", String(sound)); $("#soundBtn").textContent = sound ? "Sound on" : "Sound off";
  });
  $("#resetBtn").addEventListener("click", () => run(async () => {
    stopSpeaking();
    await fetch("/api/v22/reset", { method: "POST" }).catch(() => {});
    session = null; $("#probeResult").replaceChildren(); $("#probeHeard").hidden = true; $("#probeText").value = "";
    $("#doctorBody").dataset.key = "";
    await loadHome(); loadDoctor();
    toast("Demo reset. All fictional sessions and shared summaries were cleared.");
  }));
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
    $("#tab-patient").hidden = t.dataset.tab !== "patient";
    $("#tab-doctor").hidden = t.dataset.tab !== "doctor";
    if (t.dataset.tab === "doctor") { loadDoctor().then(() => { const k = $("#doctorBody").dataset.key; if (k && k !== "none") { doctorSeen = k.replace(/(true|false)$/, ""); $("#docBadge").hidden = true; } }); }
  }));
  const tabParam = new URLSearchParams(location.search).get("view");
  if (tabParam === "doctor") document.querySelector('.tab[data-tab="doctor"]').click();

  loadHome();
  loadDoctor();
  setInterval(() => { if (!document.hidden) loadDoctor(); }, 3000);
})();
