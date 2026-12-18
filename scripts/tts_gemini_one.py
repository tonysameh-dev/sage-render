import base64, json, os, sys, time, urllib.parse, urllib.request, wave

MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
VOICE = os.environ.get("GEMINI_TTS_VOICE", "Charon")
KEYS = [k.strip() for k in (os.environ.get("GEMINI_KEYS") or "").split(",") if k.strip()]
BASE = os.environ.get("WB", "https://tony-agent.tonytony03345.workers.dev")
TK = os.environ["TK"]
JOB = os.environ["JOBID"]
TEXT = os.environ["TEXT"].strip()

def synth(text, key):
    body = json.dumps({"contents": [{"parts": [{"text": text}]}],
        "generationConfig": {"responseModalities": ["AUDIO"],
        "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}}}).encode()
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent" % MODEL,
        data=body, method="POST", headers={"x-goog-api-key": key, "content-type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=180))
    return base64.b64decode(d["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])

last = None
for i in range(max(1, len(KEYS))):
    try:
        pcm = synth("[لهجة مصرية] " + TEXT + ".", KEYS[i % len(KEYS)])
        w = wave.open("/tmp/out.wav", "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(pcm); w.close()
        data = open("/tmp/out.wav", "rb").read()
        r = urllib.request.Request(BASE + "/ttsq/put?k=" + TK + "&id=" + urllib.parse.quote(JOB), data=data, method="POST",
            headers={"content-type": "audio/wav", "user-agent": "Mozilla/5.0"})
        with urllib.request.urlopen(r, timeout=90) as resp:
            print("put", resp.status, resp.read()[:120], "bytes", len(data), flush=True)
        sys.exit(0)
    except Exception as e:
        last = e
        print("key %d failed: %s" % (i, e), flush=True)
        time.sleep(2)
print("all keys failed:", last, flush=True)
sys.exit(1)
