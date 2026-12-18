"""Voice-first pass: wait for every scene voice, then set each scene's duration
to its own audio length plus a small margin, so scenes never sit in silence.

Runs before the Remotion render, so the render uses the real voice lengths.
Writes voices/a<i>.wav for the mux step and rewrites props.json in place.
"""
import json
import os
import subprocess
import time
import urllib.request

PAD = float(os.environ.get("SCENE_PAD", "0.25"))
MAX_SCENE = float(os.environ.get("SCENE_MAX", "9.0"))
WAIT_S = int(os.environ.get("AUDIO_WAIT_S", "420"))
OUT_DIR = os.environ.get("VOICE_DIR", "voices")

audio = json.loads(os.environ["AUDIO"])
props = json.load(open("props.json", encoding="utf-8"))
scenes = props["scenes"]
os.makedirs(OUT_DIR, exist_ok=True)

deadline = time.time() + WAIT_S


def fetch(url):
    last = "not tried"
    while True:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            if len(data) >= 2000:
                return data
            last = "too small (%d bytes)" % len(data)
        except Exception as e:
            last = str(e)
        if time.time() > deadline:
            print("MISSING after %ds: %s (%s)" % (WAIT_S, url, last), flush=True)
            return None
        time.sleep(5)


def duration(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", path],
        capture_output=True, text=True, check=True,
    )
    return float(r.stdout.strip() or 0)


missing = []
durs = []
for i, url in enumerate(audio):
    data = fetch(url)
    if data is None:
        missing.append(i)
        durs.append(None)
        continue
    raw = os.path.join(OUT_DIR, "raw%d.wav" % i)
    open(raw, "wb").write(data)
    # Trim the leading/trailing silence the TTS leaves, so the scene ends right after the voice.
    wav = os.path.join(OUT_DIR, "a%d.wav" % i)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", raw, "-af",
         "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,"
         "areverse,"
         "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,"
         "areverse",
         "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", wav],
        check=True,
    )
    os.remove(raw)
    d = duration(wav)
    durs.append(d)

if missing:
    print("FAILED: voice missing for scenes %s" % missing, flush=True)
    raise SystemExit(2)

new_scenes = []
long_ones = []
for i, s in enumerate(scenes):
    d = durs[i]
    if d > MAX_SCENE:
        long_ones.append((i, round(d, 2)))
    ns = dict(s)
    ns["dur"] = round(max(1.5, d + PAD), 2)
    ns["audio"] = round(d, 2)
    new_scenes.append(ns)

props["scenes"] = new_scenes
json.dump(props, open("props.json", "w", encoding="utf-8"), ensure_ascii=False)

total = sum(s["dur"] for s in new_scenes)
print("voice-first: scenes=%d audio_total=%.2fs video_total=%.2fs pad=%.2fs"
      % (len(new_scenes), sum(durs), total, PAD), flush=True)
for i, s in enumerate(new_scenes):
    print("  scene %d audio=%.2fs dur=%.2fs" % (i, s["audio"], s["dur"]), flush=True)
if long_ones:
    print("LONG scenes over %.1fs: %s" % (MAX_SCENE, long_ones), flush=True)
