// Sage TTS queue worker — dispatches each item to GitHub Actions (Chatterbox Egyptian).
// The Actions run synthesizes the wav and POSTs it back to /ttsq/put itself.
const B = process.env.WB || "https://tony-agent.tonytony03345.workers.dev";
const TK = process.env.TK || "tk_650e1900e94adb1ca382e9e3";
const PAT = process.env.GH_PAT || "";
const REPO = process.env.GH_REPO || "tonysameh-dev/sage-render";
const WF = process.env.GH_WF || "tts-gemini.yml";
const POLL = 1500;
const GIVE_UP_MS = 8 * 60 * 1000;

const log = (...a) => console.log(new Date().toISOString(), a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const pending = new Map(); // id -> dispatchedAt ms

async function dispatch(item) {
  if (!PAT) throw new Error("no-pat");
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WF}/dispatches`, {
    method: "POST",
    headers: {
      "authorization": `token ${PAT}`,
      "accept": "application/vnd.github+json",
      "content-type": "application/json",
      "user-agent": "sage-ttsq",
    },
    body: JSON.stringify({ ref: "main", inputs: { id: item.id, text: item.text, tk: TK, voice: item.voice || "arzcs_male" } }),
    signal: AbortSignal.timeout(20000),
  });
  if (r.status !== 204) throw new Error("dispatch-" + r.status + "-" + (await r.text()).slice(0, 120));
}

async function audioReady(id) {
  try {
    const r = await fetch(B + "/gha/audio?k=" + TK + "&name=" + encodeURIComponent(id), { method: "GET", signal: AbortSignal.timeout(20000) });
    return r.ok && Number(r.headers.get("content-length") || 0) > 1000;
  } catch (e) { return false; }
}

async function failItem(id, why) {
  log("fail", id, why);
  try {
    await fetch(B + "/ttsq/put?k=" + TK + "&id=" + encodeURIComponent(id), {
      method: "POST", headers: { "content-type": "audio/wav" }, body: new Uint8Array(0),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e2) {}
}

async function main() {
  log("tts queue worker up (actions mode)", { repo: REPO, wf: WF, pat: !!PAT });
  for (;;) {
    try {
      for (const [id, t] of pending) {
        if (Date.now() - t > GIVE_UP_MS) {
          pending.delete(id);
          if (await audioReady(id)) log("delivered", id); else await failItem(id, "timeout");
        }
      }
    } catch (e) {}
    let item = null;
    try {
      const r = await fetch(B + "/ttsq/next?k=" + TK, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      item = j && j.item;
    } catch (e) { item = null; }
    if (!item) { await sleep(POLL); continue; }
    try {
      await dispatch(item);
      pending.set(item.id, Date.now());
      log("dispatched", item.id, "chars=" + (item.text || "").length);
    } catch (e) {
      await failItem(item.id, String((e && e.message) || e));
    }
  }
}

main().catch(e => { log("FATAL", String((e && e.stack) || e)); process.exit(1); });
