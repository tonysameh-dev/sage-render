import io
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import torch
from huggingface_hub import snapshot_download

_orig_load = torch.load


def _cpu_load(*a, **k):
    k.setdefault("map_location", torch.device("cpu"))
    return _orig_load(*a, **k)


torch.load = _cpu_load

SPACE = Path("space")
sys.path.insert(0, str(SPACE))

from src.chatterbox.mtl_tts import ChatterboxMultilingualTTS  # noqa: E402

REPO_ID = "oddadmix/chatterbox-egyptian-v0"
PROMPT_URL = "https://storage.googleapis.com/chatterbox-demo-samples/mtl_prompts/ar_f/ar_prompts2.flac"

BASE = os.environ.get("WB", "https://tony-agent.tonytony03345.workers.dev")
TK = os.environ["TK"]
JOB = os.environ["JOBID"]
TEXT = os.environ["TEXT"].strip()

t0 = time.time()


def log(*a):
    print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)


prompt_path = Path("/tmp/ar_prompts2.flac")
if not prompt_path.exists():
    urllib.request.urlretrieve(PROMPT_URL, prompt_path)
log("prompt", prompt_path.stat().st_size, "bytes")

ckpt = Path(
    snapshot_download(
        repo_id=REPO_ID,
        repo_type="model",
        revision="main",
        allow_patterns=[
            "ve.pt",
            "t3_mtl23ls_v2.safetensors",
            "s3gen.pt",
            "grapheme_mtl_merged_expanded_v1.json",
            "conds.pt",
            "Cangjie5_TC.json",
        ],
    )
)
log("checkpoint", ckpt)

model = ChatterboxMultilingualTTS.from_checkpoint(str(ckpt) + "/", "cpu")
log("model loaded")

wav = model.generate(
    TEXT[:300],
    language_id="ar",
    exaggeration=0.5,
    temperature=0.8,
    cfg_weight=0.5,
    audio_prompt_path=str(prompt_path),
)
sr = int(model.sr)
audio = wav.squeeze(0).detach().cpu().numpy().astype(np.float32)
log("generated", len(audio) / sr, "s at", sr, "Hz")

import soundfile as sf  # noqa: E402

buf = io.BytesIO()
sf.write(buf, audio, sr, format="WAV", subtype="PCM_16")
data = buf.getvalue()
log("wav bytes", len(data))

url = f"{BASE}/ttsq/put?k={TK}&id={urllib.parse.quote(JOB)}"
req = urllib.request.Request(
    url,
    data=data,
    method="POST",
    headers={"content-type": "audio/wav", "user-agent": "Mozilla/5.0"},
)
with urllib.request.urlopen(req, timeout=90) as r:
    log("put", r.status, r.read()[:200])
