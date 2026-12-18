"""Mux per-scene voiceover WAVs onto a rendered video (scenes in props.json order).

Strict by design: a video without voice is never accepted. This waits up to
AUDIO_WAIT_S (default 180s) for every voice file, fails if any is still missing,
and verifies with ffprobe that the final file really carries an audio track whose
length matches the video before letting it through.
"""
import json
import os
import subprocess
import time
import urllib.request

audio = json.loads(os.environ.get("AUDIO") or "[]") or []
LOCAL_DIR = os.environ.get("AUDIO_LOCAL_DIR", "").strip()
out = os.environ.get("OUT", "out.mp4")
props = json.load(open("props.json", encoding="utf-8"))
WAIT_S = int(os.environ.get("AUDIO_WAIT_S", "180"))
deadline = time.time() + WAIT_S


def local_wav(i):
    """Voice file generated in this run (KemeTone path) instead of the worker queue."""
    if not LOCAL_DIR:
        return None
    p = os.path.join(LOCAL_DIR, "scene%d.wav" % (i + 1))
    if os.path.exists(p) and os.path.getsize(p) >= 2000:
        return open(p, "rb").read()
    return None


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
        except Exception as e:  # 404 while the voice queue catches up, timeouts, etc.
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


def has_audio(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
         "stream=codec_type", "-of", "default=nw=1:nk=1", path],
        capture_output=True, text=True,
    )
    return "audio" in (r.stdout or "")


missing = []
segs = []
for i in range(len(props["scenes"])):
    url = audio[i] if i < len(audio) else ""
    dur = str(props["scenes"][i].get("dur", 4.5))
    data = local_wav(i)
    if data is None and url:
        data = fetch(url)
    if data is None:
        missing.append(i)
        continue
    wav = "a%d.wav" % i
    open(wav, "wb").write(data)
    seg = "p%d.m4a" % i
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", wav, "-af", "adelay=350|350,apad",
         "-t", dur, "-ar", "44100", "-ac", "1", "-c:a", "aac", "-b:a", "128k", seg],
        check=True,
    )
    segs.append(seg)

if missing:
    print("FAILED: voice missing for scenes %s - not delivering a silent video" % missing, flush=True)
    raise SystemExit(2)

with open("list.txt", "w") as f:
    f.write("\n".join("file '%s'" % s for s in segs))

subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                "-i", "list.txt", "-c", "copy", "full.m4a"], check=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out, "-i", "full.m4a",
                "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "128k", "-shortest", "final.mp4"], check=True)
os.replace("final.mp4", out)

vd, ad = duration(out), duration("full.m4a")
if not has_audio(out):
    print("FAILED: %s has no audio track after muxing" % out, flush=True)
    raise SystemExit(3)
if abs(vd - ad) > 1.5:
    print("FAILED: audio length %.2fs does not match video %.2fs" % (ad, vd), flush=True)
    raise SystemExit(4)

print("muxed", out, os.path.getsize(out), "bytes", "video=%.2fs audio=%.2fs scenes=%d" % (vd, ad, len(segs)))
