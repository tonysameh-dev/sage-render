"""Generate per-scene Egyptian voiceovers with KemeTone (CPU) inside the render job.

Reads props.json (scenes[].text) and writes scene1.wav..sceneN.wav into VOICE_OUT.
mux.py picks them up when AUDIO_LOCAL_DIR points at that folder.
"""
import json
import os
import sys
import time
from pathlib import Path

import torch
import soundfile as sf

PROPS = os.environ.get("PROPS_FILE", "props.json")
VOICE_OUT = Path(os.environ.get("VOICE_OUT", "/tmp/voice"))
REPO = Path(os.environ.get("KEMETONE_REPO", "/tmp/kemetone"))

props = json.load(open(PROPS, encoding="utf-8"))
scenes = props.get("scenes") or []
VOICE_OUT.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(REPO))
os.chdir(REPO)

from kokoro import KModel
from kemetone import EgyptianG2P

torch.set_num_threads(os.cpu_count() or 4)
t0 = time.time()
model = KModel(repo_id="Rabe3/kemetone", config="config.json", model="kemetone.pth").eval()
voice = torch.load("voices/kemetone.pt", map_location="cpu")
g2p = EgyptianG2P()
print("kemetone_ready_s", round(time.time() - t0, 1), flush=True)

total_audio = 0.0
total_wall = 0.0
for i, sc in enumerate(scenes):
    text = str((sc or {}).get("text") or "").strip()
    if not text:
        continue
    t0 = time.time()
    ipa = g2p(text)
    with torch.no_grad():
        audio = model(ipa, voice[len(ipa) - 1])
    wall = time.time() - t0
    dur = len(audio) / 24000
    total_audio += dur
    total_wall += wall
    sf.write(str(VOICE_OUT / ("scene%d.wav" % (i + 1))), audio.cpu().numpy(), 24000)
    print(json.dumps({"scene": i + 1, "chars": len(text), "audio_s": round(dur, 2),
                      "wall_s": round(wall, 1)}), flush=True)

print(json.dumps({"scenes": len(scenes), "total_audio_s": round(total_audio, 1),
                  "total_wall_s": round(total_wall, 1),
                  "per_scene_avg_s": round(total_wall / max(len(scenes), 1), 1)}), flush=True)
