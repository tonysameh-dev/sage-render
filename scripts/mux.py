"""Mux per-scene voiceover WAVs onto a rendered video (scenes in props.json order).

Resilient by design: the audio queue on the server can lag behind the render, so this
waits up to AUDIO_WAIT_S (default 180s) for the voice files and, if any are still
missing, keeps the scene silent instead of failing the whole render. A video with a
couple of silent scenes is always better than a video that never arrives.
"""
import json
import os
import subprocess
import time
import urllib.request

audio = json.loads(os.environ["AUDIO"])
out = os.environ.get("OUT", "out.mp4")
props = json.load(open("props.json", encoding="utf-8"))
WAIT_S = int(os.environ.get("AUDIO_WAIT_S", "180"))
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
        except Exception as e:  # 404 while the queue catches up, timeouts, etc.
            last = str(e)
        if time.time() > deadline:
            print("audio missing after %ds: %s (%s)" % (WAIT_S, url, last), flush=True)
            return None
        time.sleep(5)


segs = []
got = 0
for i, url in enumerate(audio):
    dur = str(props["scenes"][i].get("dur", 4.5))
    wav = "a%d.wav" % i
    seg = "p%d.m4a" % i
    data = fetch(url)
    if data is None:
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono",
             "-t", dur, "-c:a", "aac", "-b:a", "128k", seg],
            check=True,
        )
    else:
        open(wav, "wb").write(data)
        got += 1
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", wav, "-af", "adelay=350|350,apad",
             "-t", dur, "-ar", "44100", "-ac", "1", "-c:a", "aac", "-b:a", "128k", seg],
            check=True,
        )
    segs.append(seg)

if not got:
    print("no voice audio available at all; delivering the video without voice", flush=True)
    raise SystemExit(0)

with open("list.txt", "w") as f:
    f.write("\n".join("file '%s'" % s for s in segs))

subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                "-i", "list.txt", "-c", "copy", "full.m4a"], check=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out, "-i", "full.m4a",
                "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "128k", "-shortest", "final.mp4"], check=True)
os.replace("final.mp4", out)
print("muxed", out, os.path.getsize(out), "bytes", "voice_scenes=%d/%d" % (got, len(audio)))
