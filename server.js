// SunoRx server: serves the web app, keeps the shared clinic state, and
// (optionally) relays AI requests to Claude when ANTHROPIC_API_KEY is set.
// Uses only Node's built-in modules, so there is nothing to install.

"use strict";

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const engine = require("./engine-bridge");

const PORT = Number(process.env.PORT) || 3000;
// Loopback by default: this demo must not be reachable from other machines.
// Docker sets HOST=0.0.0.0 inside the container and publishes the port on 127.0.0.1 only.
const HOST = process.env.HOST || "127.0.0.1";
const API_KEY = (process.env.ANTHROPIC_API_KEY || "").trim();
const MODEL_QUICK = process.env.SUNORX_MODEL_QUICK || "claude-haiku-5-5";
const MODEL_DEFAULT = process.env.SUNORX_MODEL || "claude-sonnet-5-5";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = process.env.SUNORX_DATA_DIR || path.join(__dirname, "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const MAX_BODY = 12 * 1024 * 1024; // report photos can be a few MB

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json"
};

/* ---------- Shared state (one clinic, fictional data) ---------- */

let store = { version: 0, data: null };

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.version === "number") store = parsed;
    console.log(`Loaded saved state (version ${store.version}).`);
  } catch {
    console.log("No saved state yet; the app will seed example data on first open.");
  }
}

let saveTimer = null;
function persistState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = STATE_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(store));
      fs.renameSync(tmp, STATE_FILE);
    } catch (e) {
      console.warn("Could not save state:", e.message);
    }
  }, 250);
}

/* ---------- Helpers ---------- */

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error("Body too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (urlPath === "/") urlPath = "/index.html";
  if (urlPath === "/v22" || urlPath === "/v22/") urlPath = "/v22.html";
  const filePath = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end("Forbidden"); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Single-page app: unknown paths fall back to the main screen.
      fs.readFile(path.join(PUBLIC_DIR, "index.html"), (e2, html) => {
        if (e2) { res.writeHead(404); res.end("Not found"); return; }
        res.writeHead(200, { "Content-Type": MIME[".html"] });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": urlPath.endsWith(".html") ? "no-cache" : "public, max-age=300"
    });
    res.end(data);
  });
}

/* ---------- Claude relay ---------- */

// Pull the first JSON object or array out of a model reply.
function extractJSON(text) {
  const cleaned = String(text || "").replace(/```(?:json)?/gi, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const start = cleaned.search(/[{[]/);
  if (start === -1) throw new Error("No JSON in reply");
  const open = cleaned[start], close = open === "{" ? "}" : "]";
  const end = cleaned.lastIndexOf(close);
  return JSON.parse(cleaned.slice(start, end + 1));
}

function callClaude({ prompt, images, tier }) {
  const content = [];
  for (const img of images || []) {
    const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(img || "");
    if (m) content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
  }
  content.push({ type: "text", text: String(prompt || "") });
  const payload = JSON.stringify({
    model: tier === "quick" ? MODEL_QUICK : MODEL_DEFAULT,
    max_tokens: 1500,
    system: "You are part of SunoRx, a voice-first healthcare assistant prototype for India. Reply with only valid JSON and nothing else. Never diagnose or prescribe.",
    messages: [{ role: "user", content }]
  });

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: "api.anthropic.com",
      path: "/v1/messages",
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
        "content-length": Buffer.byteLength(payload)
      },
      timeout: 45000
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        if (res.statusCode !== 200) {
          return reject(Object.assign(new Error(`Claude API returned ${res.statusCode}`), { status: 502, detail: raw.slice(0, 300) }));
        }
        try {
          const msg = JSON.parse(raw);
          const text = (msg.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
          resolve(extractJSON(text));
        } catch (e) {
          reject(Object.assign(new Error("Could not read the AI reply as JSON"), { status: 502 }));
        }
      });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("Claude API timed out"), { status: 504 })));
    req.on("error", reject);
    req.end(payload);
  });
}

/* ---------- V2.2 engine demo (fictional, controlled) ---------- */

// Narrow, named actions only. The browser can name an action and pass a few
// bounded fields; identity, consent and reviewer approvals are created server-side.
const V22_POST = {
  "probe": "probe", "open": "open", "answer": "answer", "correct-onset": "correct_onset",
  "language": "language", "replay": "replay", "attach": "attach", "remove-attachment": "remove_attachment",
  "preview": "preview", "request-correction": "request_correction", "confirm": "confirm", "share": "share"
};
const V22_GET = { "home": "home", "session": "session", "doctor": "doctor" };
const V22_FIELDS = ["text", "lang", "source", "patient_id", "file", "attachment_id", "sha256"];
const V22_MAX_BODY = 8 * 1024;

function readSmallBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > V22_MAX_BODY) { reject(Object.assign(new Error("Body too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        const b = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!b || typeof b !== "object" || Array.isArray(b)) throw new Error();
        resolve(b);
      } catch { reject(Object.assign(new Error("Invalid JSON"), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

async function handleV22(req, res, name) {
  if (name === "status" && req.method === "GET") return sendJSON(res, 200, engine.getStatus());
  if (name === "reset" && req.method === "POST") { await engine.reset(); return sendJSON(res, 200, engine.getStatus()); }
  let op = null, args = {};
  if (req.method === "GET" && V22_GET[name]) op = V22_GET[name];
  else if (req.method === "POST" && V22_POST[name]) {
    op = V22_POST[name];
    const body = await readSmallBody(req);
    for (const k of V22_FIELDS) if (k in body) args[k] = body[k];
  }
  if (!op) return sendJSON(res, 404, { error: "not_found" });
  try {
    const reply = await engine.call(op, args);
    if (reply.ok) return sendJSON(res, 200, reply.result);
    if (reply.error === "denied") return sendJSON(res, 409, { error: "denied", reason: reply.reason });
    if (reply.error === "internal") return sendJSON(res, 500, { error: "engine_error", action: "manual_review", reason: "The engine could not complete this safely." });
    return sendJSON(res, 400, { error: reply.error });
  } catch (e) {
    // Fail closed: no fallback rules, no silent new session.
    return sendJSON(res, 503, { error: e.code || "engine_unavailable", action: "manual_review", reason: e.message });
  }
}

/* ---------- Routes ---------- */

async function handleApi(req, res, pathname) {
  if (pathname === "/api/health") return sendJSON(res, 200, { ok: true });
  if (pathname.startsWith("/api/v22/")) return handleV22(req, res, pathname.slice("/api/v22/".length));

  if (pathname === "/api/status" && req.method === "GET") {
    return sendJSON(res, 200, { ai: Boolean(API_KEY), aiMessage: API_KEY ? "Claude connected" : "Key not set: ANTHROPIC_API_KEY is empty, so SunoRx uses its built-in rules.", version: store.version });
  }

  if (pathname === "/api/state" && req.method === "GET") {
    return sendJSON(res, 200, store);
  }

  if (pathname === "/api/state" && req.method === "PUT") {
    const body = await readBody(req);
    if (!body || typeof body.data !== "object" || body.data === null) return sendJSON(res, 400, { error: "missing_data" });
    store = { version: store.version + 1, data: body.data };
    persistState();
    return sendJSON(res, 200, { version: store.version });
  }

  if (pathname === "/api/reset" && req.method === "POST") {
    store = { version: store.version + 1, data: null };
    persistState();
    return sendJSON(res, 200, { version: store.version });
  }

  if (pathname === "/api/ai" && req.method === "POST") {
    if (!API_KEY) return sendJSON(res, 503, { error: "key_not_set", message: "ANTHROPIC_API_KEY is not set. SunoRx falls back to built-in rules." });
    const body = await readBody(req);
    if (!body.prompt) return sendJSON(res, 400, { error: "missing_prompt" });
    try {
      const result = await callClaude({ prompt: body.prompt, images: body.images, tier: body.tier });
      return sendJSON(res, 200, { result });
    } catch (e) {
      console.warn("AI request failed:", e.message, e.detail || "");
      return sendJSON(res, e.status || 502, { error: "ai_failed", message: e.message });
    }
  }

  return sendJSON(res, 404, { error: "not_found" });
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  try {
    if (pathname.startsWith("/api/")) await handleApi(req, res, pathname);
    else serveStatic(req, res);
  } catch (e) {
    sendJSON(res, e.status || 500, { error: "server_error", message: e.message });
  }
});

loadState();
engine.start().then(() => {
  const st = engine.getStatus();
  console.log(st.status === "ready" ? "V2.2 engine: ready (open /v22 for the controlled demo)." : "V2.2 engine: " + st.message + " The classic demo still works.");
});
server.listen(PORT, HOST, () => {
  console.log(`SunoRx is running on http://localhost:${PORT}  (classic demo: /   V2.2 engine demo: /v22)`);
  console.log(API_KEY ? "AI: Claude key found." : "AI: key not set. The app works with built-in rules; set ANTHROPIC_API_KEY to enable Claude.");
});
