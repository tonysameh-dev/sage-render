import torch as _t
_orig_load = _t.load
def _cpu_load(*a, **kw):
    kw["map_location"] = _t.device("cpu")
    return _orig_load(*a, **kw)
_t.load = _cpu_load

import sys, os, time, json
from pathlib import Path
import torch
from huggingface_hub import snapshot_download
from safetensors.torch import load_file as load_safetensors

repo = sys.argv[1]
sys.path.insert(0, repo)
from src.chatterbox.mtl_tts import ChatterboxMultilingualTTS

DEVICE = "cpu"
torch.set_num_threads(os.cpu_count() or 4)
print("cpus", os.cpu_count(), "threads", torch.get_num_threads(), flush=True)

t0 = time.time()
ckpt = Path(snapshot_download(repo_id="NAMAA-Space/NAMAA-Egyptian-TTS", repo_type="model",
    allow_patterns=["ve.pt", "t3_mtl23ls_v2.safetensors", "s3gen.pt",
                    "grapheme_mtl_merged_expanded_v1.json", "conds.pt", "Cangjie5_TC.json"]))
print("download_ckpt_s", round(time.time() - t0, 1), flush=True)

t0 = time.time()
m = ChatterboxMultilingualTTS.from_pretrained(device=DEVICE)
print("load_base_s", round(time.time() - t0, 1), flush=True)
t3 = load_safetensors(str(ckpt / "t3_mtl23ls_v2.safetensors"), device=DEVICE)
m.t3.load_state_dict(t3)
m.t3.to(DEVICE).eval()
print("ckpt_loaded", flush=True)

prompt = str(Path(repo) / "female_voice.wav")
print("prompt_exists", os.path.exists(prompt), flush=True)

texts = [
    "short|أنا سبت الشغل و راجع دلوقتي على طول.",
    "medium|النهاردة هنشوف حاجة غريبة جدا في الشارع، خد بالك ومتتحركش من مكانك.",
    "long|يا جماعة الخير، الصبر مفتاح الفرج، وكل واحد فينا لازم يعرف إن الأمل موجود، ومهما الدنيا ضاقت هيفضل فيه خير.",
    "medium2|النهاردة هنشوف حاجة غريبة جدا في الشارع، خد بالك ومتتحركش من مكانك.",
]
outdir = Path("/tmp/out"); outdir.mkdir(exist_ok=True)
import torchaudio
for row in texts:
    label, t = row.split("|", 1)
    t0 = time.time()
    wav = m.generate(t, language_id="ar", exaggeration=0.5, temperature=0.8,
                     cfg_weight=0.5, audio_prompt_path=prompt)
    wall = time.time() - t0
    dur = len(wav.squeeze(0)) / m.sr
    try:
        torchaudio.save(str(outdir / (label + ".wav")), wav if wav.dim() == 2 else wav.unsqueeze(0), m.sr)
    except Exception as e:
        print("save_err", e, flush=True)
    print(json.dumps({"label": label, "chars": len(t), "audio_s": round(dur, 2),
                      "wall_s": round(wall, 1), "rtf": round(wall / max(dur, 0.01), 2)}), flush=True)
print("DONE", flush=True)
