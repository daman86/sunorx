// SunoRx browser adapters.
// - SunoVoice.dictation(): wraps the browser's Web Speech API (Chrome, Edge,
//   Android Chrome) behind a small start/stop/onPartial/onFinal/onState interface.
// - SunoVoice.ai(): calls the SunoRx server, which relays to Claude only when
//   ANTHROPIC_API_KEY is set. Without a key it reports "key_not_set" and the app
//   falls back to its built-in rules.
(function () {
  "use strict";

  const LANG_TAG = { hi: "hi-IN", en: "en-IN" };

  function dictation() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return null;

    const handlers = { partial: [], final: [], state: [] };
    const emit = (kind, payload) => handlers[kind].forEach((fn) => { try { fn(payload); } catch (e) { console.error(e); } });

    let rec = null;
    let isActive = false;
    let stopReason = "stopped";

    function build(lang) {
      const r = new Rec();
      r.lang = LANG_TAG[lang] || lang || "hi-IN";
      r.interimResults = true;
      r.continuous = true;
      r.maxAlternatives = 1;

      r.onstart = () => { isActive = true; emit("state", { state: "listening" }); };
      r.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0] ? res[0].transcript : "";
          if (res.isFinal) emit("final", { text: (text.startsWith(" ") ? "" : " ") + text });
          else interim += text;
        }
        emit("partial", { text: interim });
      };
      r.onerror = (event) => {
        const map = {
          "not-allowed": "not_granted",
          "service-not-allowed": "not_granted",
          "audio-capture": "unavailable",
          "network": "upstream_error",
          "language-not-supported": "unavailable",
          "no-speech": "stopped",
          "aborted": "viewer_stopped"
        };
        stopReason = map[event.error] || "upstream_error";
      };
      r.onend = () => {
        isActive = false;
        emit("state", { state: "idle", reason: stopReason });
        stopReason = "stopped";
      };
      return r;
    }

    return {
      // Must be called straight from a click, so the browser allows the microphone.
      start(opts) {
        try {
          if (isActive && rec) rec.abort();
          rec = build(opts && opts.language);
          stopReason = "stopped";
          rec.start();
          return Promise.resolve();
        } catch (e) {
          return Promise.reject({ code: "unavailable", message: e.message });
        }
      },
      stop() {
        if (rec && isActive) { stopReason = "stopped"; rec.stop(); }
        return Promise.resolve();
      },
      active() { return isActive; },
      onPartial(fn) { handlers.partial.push(fn); },
      onFinal(fn) { handlers.final.push(fn); },
      onState(fn) { handlers.state.push(fn); }
    };
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  async function ai() {
    let status;
    try {
      const res = await fetch("api/status", { cache: "no-store" });
      status = await res.json();
    } catch {
      return { client: null, message: "Server not reachable" };
    }
    if (!status.ai) return { client: null, message: status.aiMessage || "Key not set" };

    const client = {
      async json(prompt, opts = {}) {
        const images = [];
        for (const b of opts.images || []) images.push(typeof b === "string" ? b : await blobToDataURL(b));
        const res = await fetch("api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, images, tier: opts.modelTier === "quick" ? "quick" : "default" })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw { code: body.error || "ai_failed", message: body.message || `HTTP ${res.status}` };
        return body.result;
      },
      async limits() { return { images: true }; }
    };
    return { client, message: "Claude connected" };
  }

  // Pick the clearest installed voice for Hindi or Indian English.
  function pickVoice(lang) {
    if (!("speechSynthesis" in window)) return null;
    const voices = speechSynthesis.getVoices();
    const tag = LANG_TAG[lang] || "en-IN";
    return voices.find((v) => v.lang === tag && /google/i.test(v.name))
      || voices.find((v) => v.lang === tag)
      || voices.find((v) => v.lang && v.lang.startsWith(tag.slice(0, 2)))
      || null;
  }
  if ("speechSynthesis" in window) { try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } catch {} }

  window.SunoVoice = { dictation, ai, pickVoice, LANG_TAG };
})();
