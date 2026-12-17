"""Mux per-scene voiceover WAVs onto a rendered video (scenes in props.json order)."""
import json
import os
import subprocess
import urllib.request

audio = json.loads(os.environ["AUDIO"])
out = os.environ.get("OUT", "out.mp4")
props = json.load(open("props.json", encoding="utf-8"))

segs = []
for i, url in enumerate(audio):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=90) as r:
        data = r.read()
    if len(data) < 2000:
        raise SystemExit("audio %d too small (%d bytes)" % (i, len(data)))
    wav = "a%d.wav" % i
    open(wav, "wb").write(data)
    dur = str(props["scenes"][i].get("dur", 4.5))
    seg = "p%d.m4a" % i
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", wav, "-af", "adelay=350|350,apad",
         "-t", dur, "-ar", "44100", "-ac", "1", "-c:a", "aac", "-b:a", "128k", seg],
        check=True,
    )
    segs.append(seg)

with open("list.txt", "w") as f:
    f.write("\n".join("file '%s'" % s for s in segs))

subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                "-i", "list.txt", "-c", "copy", "full.m4a"], check=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out, "-i", "full.m4a",
                "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "128k", "-shortest", "final.mp4"], check=True)
os.replace("final.mp4", out)
print("muxed", out, os.path.getsize(out), "bytes")
