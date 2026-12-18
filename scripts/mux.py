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

audio = json.loads(os.environ.get("AUDIO") or "null") or []
if not audio:
    audio = [""] * len(json.load(open("props.json", encoding="utf-8"))["scenes"])
out = os.environ.get("OUT", "out.mp4")
props = json.load(open("props.json", encoding="utf-8"))
WAIT_S = int(os.environ.get("AUDIO_WAIT_S", "180"))
LEAD_MS = int(os.environ.get("VOICE_LEAD_MS", "100"))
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
for i, url in enumerate(audio):
    dur = str(props["scenes"][i].get("dur", 4.5))
    local = os.environ.get("VOICE_DIR")
    if local and os.path.exists(os.path.join(local, "a%d.wav" % i)):
        data = open(os.path.join(local, "a%d.wav" % i), "rb").read()
    else:
        data = fetch(url)
    if data is None:
        missing.append(i)
        continue
    wav = "a%d.wav" % i
    open(wav, "wb").write(data)
    seg = "p%d.wav" % i
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", wav, "-af", "adelay=%d|%d,apad" % (LEAD_MS, LEAD_MS),
         "-t", dur, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", seg],
        check=True,
    )
    segs.append(seg)

if missing:
    print("FAILED: voice missing for scenes %s - not delivering a silent video" % missing, flush=True)
    raise SystemExit(2)

with open("list.txt", "w") as f:
    f.write("\n".join("file '%s'" % s for s in segs))

subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                "-i", "list.txt", "-c", "copy", "full.wav"], check=True)

# Loudness: same target the voice samples used (-16 LUFS), single pass, no clipping.
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "full.wav",
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar", "44100", "-c:a", "pcm_s16le", "norm.wav"], check=True)

# Encode once at the end, higher bitrate than before (192k instead of 128k).
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out, "-i", "norm.wav",
                "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "192k", "-shortest", "final.mp4"], check=True)
os.replace("final.mp4", out)

vd, ad = duration(out), duration("norm.wav")


def loudness(path):
    """Integrated LUFS and true peak of the muxed file, straight from ffmpeg."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path,
                        "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True)
    txt = r.stderr
    start = txt.rfind("{")
    end = txt.rfind("}")
    if start == -1 or end == -1:
        return None
    try:
        data = json.loads(txt[start:end + 1])
        return float(data["input_i"]), float(data["input_tp"])
    except Exception:
        return None
if not has_audio(out):
    print("FAILED: %s has no audio track after muxing" % out, flush=True)
    raise SystemExit(3)
if abs(vd - ad) > 1.5:
    print("FAILED: audio length %.2fs does not match video %.2fs" % (ad, vd), flush=True)
    raise SystemExit(4)

loud = loudness(out)
if loud:
    print("muxed", out, os.path.getsize(out), "bytes", "video=%.2fs audio=%.2fs scenes=%d" % (vd, ad, len(segs)),
          "lufs=%.1f truepeak=%.1fdB" % loud, "clip=%s" % ("yes" if loud[1] > -0.1 else "no"))
else:
    print("muxed", out, os.path.getsize(out), "bytes", "video=%.2fs audio=%.2fs scenes=%d" % (vd, ad, len(segs)))
