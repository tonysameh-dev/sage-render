// Sage TTS queue worker — Gemini TTS directly from this server.
// One request per video: all scene lines go to Gemini in a single call, then the
// returned audio is split at its pauses into one segment per scene, trimmed, and
// each segment is posted back to /ttsq/put under the scene's own id.
// A single-item job (a chat voice note) is one request on its own.
const B = process.env.WB || "https://tony-agent.tonytony03345.workers.dev";
const TK = process.env.TK || "tk_650e1900e94adb1ca382e9e3";
const KEYS = (process.env.GEMINI_KEYS || "").split(",").map(s => s.trim()).filter(Boolean);
const MODEL = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
const VOICE = process.env.GEMINI_TTS_VOICE || "Charon";
const PAD = Number(process.env.SCENE_PAD || 0.25);
const POLL = 1500;
const BATCH_WAIT = 2500;
const WORK = process.env.WORK_DIR || "/opt/sagebot-ttsq/work";

const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const log = (...a) => console.log(new Date().toISOString(), a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let keyIdx = 0;
function nextKey() {
  const k = KEYS[keyIdx % KEYS.length];
  keyIdx++;
  return k;
}

async function synth(text) {
  if (!KEYS.length) throw new Error("no-keys");
  let last = null;
  for (let attempt = 0; attempt < KEYS.length; attempt++) {
    const key = nextKey();
    try {
      const r = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent",
        {
          method: "POST",
          headers: { "x-goog-api-key": key, "content-type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
            },
          }),
          signal: AbortSignal.timeout(180000),
        }
      );
      if (!r.ok) { last = "http-" + r.status; continue; }
      const j = await r.json();
      const data = j && j.candidates && j.candidates[0] && j.candidates[0].content &&
        j.candidates[0].content.parts && j.candidates[0].content.parts[0] &&
        j.candidates[0].content.parts[0].inlineData && j.candidates[0].content.parts[0].inlineData.data;
      if (!data) { last = "no-audio"; continue; }
      return Buffer.from(data, "base64");
    } catch (e) {
      last = String((e && e.message) || e);
    }
  }
  throw new Error("tts-failed:" + last);
}

function wavHeader(pcm, rate = 24000, ch = 1, bits = 16) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * ch * bits / 8, 28);
  h.writeUInt16LE(ch * bits / 8, 32); h.writeUInt16LE(bits, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const ff = (args) => execFileSync("ffmpeg", ["-hide_banner", "-v", "error", "-y"].concat(args), { stdio: ["ignore", "pipe", "pipe"] });
const dur = (p) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", p]).toString().trim());

function detectPauses(p) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", p, "-af", "silencedetect=n=-35dB:d=0.15", "-f", "null", "-"], { encoding: "utf8" });
  const txt = String(r.stderr || "");
  const starts = [...txt.matchAll(/silence_start: ([0-9.]+)/g)].map(m => Number(m[1]));
  const ends = [...txt.matchAll(/silence_end: ([0-9.]+)/g)].map(m => Number(m[1]));
  const pairs = [];
  for (let i = 0; i < starts.length; i++) pairs.push([starts[i], ends[i] === undefined ? null : ends[i]]);
  return pairs;
}

function trim(src, dst) {
  ff(["-i", src, "-af",
    "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse," +
    "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,areverse",
    "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", dst]);
}

async function put(id, buf) {
  const r = await fetch(B + "/ttsq/put?k=" + TK + "&id=" + encodeURIComponent(id), {
    method: "POST", headers: { "content-type": "audio/wav", "user-agent": "Mozilla/5.0" },
    body: buf, signal: AbortSignal.timeout(60000),
  });
  return r.ok;
}

async function failItem(id, why) {
  log("fail", id, why);
  try { await put(id, Buffer.alloc(0)); } catch (e) {}
}

// job-<id>-a<n>  ->  { job, idx }
function parseScene(id) {
  const m = /^(.*)-a(\d+)$/.exec(id);
  return m ? { job: m[1], idx: Number(m[2]) } : null;
}

async function runBatch(job, items) {
  const texts = items.map(it => (it.text || "").trim());
  const n = items.length;
  const dir = path.join(WORK, job.replace(/[^a-zA-Z0-9_-]/g, "_"));
  fs.mkdirSync(dir, { recursive: true });
  const full = path.join(dir, "full.wav");
  fs.writeFileSync(full, wavHeader(await synth("[لهجة مصرية] " + texts.join("، ") + ".")));

  const total = dur(full);
  const inner = detectPauses(full).filter(p => p[1] !== null && p[0] > 0.35 && p[1] < total - 0.35);
  log("batch", job, "scenes=" + n, "audio=" + total.toFixed(2) + "s", "pauses=" + inner.length);

  let cuts = null;
  if (inner.length >= n - 1) {
    const mids = inner.map(([a, b]) => Math.round(((a + b) / 2) * 1000) / 1000);
    const chars = texts.map(t => t.length);
    const totC = chars.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    const exp = chars.slice(0, -1).map(c => { acc += c; return acc / totC * total; });
    const chosen = [];
    let last = 0;
    for (const e of exp) {
      const pool = mids.filter(m => m > last + 0.2);
      if (!pool.length) { chosen.length = 0; break; }
      const pick = pool.reduce((best, m) => (Math.abs(m - e) < Math.abs(best - e) ? m : best), pool[0]);
      chosen.push(pick);
      last = pick;
    }
    if (chosen.length === n - 1) cuts = [0].concat(chosen, [total]);
  }

  if (!cuts) {
    log("batch-split-unusable", job, "-> per-scene");
    return false;
  }

  const durs = [];
  for (let i = 0; i < n; i++) {
    const seg = path.join(dir, "s" + i + ".wav");
    ff(["-i", full, "-ss", String(cuts[i]), "-to", String(cuts[i + 1]), "-c:a", "pcm_s16le", seg]);
    const out = path.join(dir, "a" + i + ".wav");
    trim(seg, out);
    durs.push(dur(out));
  }
  const rates = durs.map((d, i) => texts[i].length / Math.max(0.01, d));
  const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
  const bad = rates.map((r, i) => Math.abs(r - avg) / avg > 0.35 ? i : -1).filter(i => i >= 0);
  if (bad.length) {
    log("batch-split-suspect", job, JSON.stringify(rates.map(r => Math.round(r * 10) / 10)), "bad=" + JSON.stringify(bad), "-> per-scene");
    return false;
  }

  for (let i = 0; i < n; i++) {
    const buf = fs.readFileSync(path.join(dir, "a" + i + ".wav"));
    const ok = await put(items[i].id, buf);
    log("put", items[i].id, "bytes=" + buf.length, "dur=" + durs[i].toFixed(2), "ok=" + ok);
  }
  log("batch-done", job, "total=" + durs.reduce((a, b) => a + b, 0).toFixed(2) + "s");
  return true;
}

async function runSingle(item) {
  const dir = path.join(WORK, String(item.id).replace(/[^a-zA-Z0-9_-]/g, "_"));
  fs.mkdirSync(dir, { recursive: true });
  const raw = path.join(dir, "raw.wav");
  fs.writeFileSync(raw, wavHeader(await synth("[لهجة مصرية] " + String(item.text || "").trim() + ".")));
  const out = path.join(dir, "a.wav");
  trim(raw, out);
  const buf = fs.readFileSync(out);
  const ok = await put(item.id, buf);
  log("put", item.id, "bytes=" + buf.length, "dur=" + dur(out).toFixed(2), "ok=" + ok);
  return true;
}

async function nextItem() {
  try {
    const r = await fetch(B + "/ttsq/next?key=" + TK, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    return (j && j.item) || null;
  } catch (e) {
    return null;
  }
}

async function main() {
  log("tts queue worker up (gemini direct)", { keys: KEYS.length, voice: VOICE, model: MODEL });
  if (!KEYS.length) log("WARNING: GEMINI_KEYS is empty");
  fs.mkdirSync(WORK, { recursive: true });
  for (;;) {
    const first = await nextItem();
    if (!first) { await sleep(POLL); continue; }

    const batch = [first];
    const p0 = parseScene(first.id);
    if (p0) {
      // gather the rest of the same video's scenes
      const deadline = Date.now() + BATCH_WAIT;
      while (Date.now() < deadline) {
        const it = await nextItem();
        if (!it) { await sleep(300); continue; }
        const p = parseScene(it.id);
        if (p && p.job === p0.job) batch.push(it);
        else { await handleLoose(it); }
      }
      batch.sort((a, b) => parseScene(a.id).idx - parseScene(b.id).idx);
    }

    if (batch.length === 1) {
      try { await runSingle(batch[0]); }
      catch (e) { await failItem(batch[0].id, String((e && e.message) || e)); }
      continue;
    }

    const job = parseScene(batch[0].id).job;
    try {
      const done = await runBatch(job, batch);
      if (!done) {
        for (const it of batch) {
          try { await runSingle(it); } catch (e) { await failItem(it.id, String((e && e.message) || e)); }
          await sleep(21000);
        }
      }
    } catch (e) {
      log("batch-error", job, String((e && e.message) || e));
      for (const it of batch) await failItem(it.id, "batch-error");
    }
  }
}

async function handleLoose(it) {
  try { await runSingle(it); } catch (e) { await failItem(it.id, String((e && e.message) || e)); }
}

main().catch(e => { log("FATAL", String((e && e.stack) || e)); process.exit(1); });
