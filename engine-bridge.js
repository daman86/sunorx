// Bridge from the Node server to the SunoRx V2.2 Python engine.
// One long-lived Python child (bridge/worker.py) talks JSON lines over stdin/stdout.
// Requests are handled one at a time, with ids, a timeout and size limits.
// If the worker stops or misbehaves, the demo fails closed until someone presses Reset.

"use strict";

const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const PYTHON = process.env.SUNORX_PYTHON || "python3";
const ENGINE_DIR = path.resolve(process.env.SUNORX_ENGINE_DIR || path.join(__dirname, "engine"));
const WORKER = path.join(__dirname, "bridge", "worker.py");
const TIMEOUT_MS = 20000;
const MAX_LINE = 2 * 1024 * 1024;

let child = null;
let status = "stopped";       // starting | ready | unavailable | lost
let statusMessage = "";
let info = null;
let nextId = 1;
let pending = new Map();
let queue = Promise.resolve();
let buffer = "";

function failAll(reason) {
  for (const [, p] of pending) { clearTimeout(p.timer); p.reject(Object.assign(new Error(reason), { code: "engine_lost" })); }
  pending = new Map();
}

function onLine(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return markLost("worker sent a malformed reply"); }
  if (msg.id === "ready") { status = "ready"; info = msg.result; statusMessage = "Engine ready"; return; }
  const p = pending.get(msg.id);
  if (!p) return; // late reply after a timeout: ignore
  pending.delete(msg.id);
  clearTimeout(p.timer);
  p.resolve(msg);
}

function markLost(reason) {
  if (status === "lost" || status === "unavailable") return;
  status = "lost";
  statusMessage = "Demo engine stopped (" + reason + "). The demo session is lost; press Reset to start again.";
  console.warn("V2.2 engine:", reason);
  failAll(reason);
  if (child) { try { child.kill(); } catch {} child = null; }
}

function start() {
  return new Promise((resolve) => {
    if (!fs.existsSync(path.join(ENGINE_DIR, "decision_engine.py"))) {
      status = "unavailable"; statusMessage = "V2.2 engine folder not found at " + ENGINE_DIR + "."; return resolve();
    }
    status = "starting"; statusMessage = "Starting engine"; buffer = ""; info = null;
    try {
      // -I: isolated mode (no user site-packages, no env overrides). No shell is used.
      child = spawn(PYTHON, ["-I", WORKER, ENGINE_DIR], { cwd: ENGINE_DIR, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    } catch (e) {
      status = "unavailable"; statusMessage = "Could not start Python (" + PYTHON + "): " + e.message; return resolve();
    }
    const me = child;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      if (buffer.length > MAX_LINE) return markLost("reply too large");
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1);
        if (line) onLine(line);
        if (status === "ready" && resolve) { resolve(); resolve = null; }
      }
    });
    // Technical errors only (the worker never prints patient content to stderr).
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d) => console.warn("V2.2 engine stderr:", String(d).slice(0, 500)));
    child.on("error", (e) => {
      if (me !== child) return;
      status = "unavailable";
      statusMessage = e.code === "ENOENT"
        ? "Python not found (" + PYTHON + "). Install Python 3.10+ and jsonschema, or set SUNORX_PYTHON."
        : "Engine could not start: " + e.message;
      child = null; failAll(statusMessage); if (resolve) { resolve(); resolve = null; }
    });
    child.on("exit", (code) => {
      if (me !== child) return;
      if (status === "starting") {
        status = "unavailable";
        statusMessage = "Engine exited during start-up (code " + code + "). Check that Python 3.10+ and jsonschema are installed (pip install -r engine/requirements.txt).";
        child = null; failAll(statusMessage); if (resolve) { resolve(); resolve = null; }
      } else markLost("worker exited with code " + code);
    });
    setTimeout(() => {
      if (status === "starting") { markLost("start-up timed out"); status = "unavailable"; }
      if (resolve) { resolve(); resolve = null; }
    }, 30000);
  });
}

function rawCall(op, args) {
  return new Promise((resolve, reject) => {
    if (status !== "ready" || !child) return reject(Object.assign(new Error(statusMessage || "engine not ready"), { code: status === "lost" ? "engine_lost" : "engine_unavailable" }));
    const id = nextId++;
    const timer = setTimeout(() => { pending.delete(id); markLost("request timed out"); reject(Object.assign(new Error("timed out"), { code: "engine_lost" })); }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ id, op, args: args || {} }) + "\n");
  });
}

// Serialize: one operation at a time for the single demo encounter.
function call(op, args) {
  const run = queue.then(() => rawCall(op, args));
  queue = run.catch(() => {});
  return run;
}

async function reset() {
  if (status === "ready") {
    try { await call("reset"); return; } catch {}
  }
  if (child) { const c = child; child = null; try { c.kill(); } catch {} }
  failAll("reset");
  await start();
}

function getStatus() {
  return { status, message: statusMessage, info, python: PYTHON };
}

module.exports = { start, call, reset, getStatus };
