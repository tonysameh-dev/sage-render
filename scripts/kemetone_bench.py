import sys, os, time, json
from pathlib import Path
import torch, soundfile as sf

repo = Path(sys.argv[1])
sys.path.insert(0, str(repo))
os.chdir(repo)
torch.set_num_threads(os.cpu_count() or 4)
print("cpus", os.cpu_count(), "threads", torch.get_num_threads(), flush=True)

from kokoro import KModel
from kemetone import EgyptianG2P

t0 = time.time()
model = KModel(repo_id="Rabe3/kemetone", config="config.json", model="kemetone.pth").eval()
print("load_model_s", round(time.time() - t0, 1), flush=True)
t0 = time.time()
voice = torch.load("voices/kemetone.pt", map_location="cpu")
g2p = EgyptianG2P()
print("load_voice_g2p_s", round(time.time() - t0, 1), flush=True)

texts = [
    "النهاردة هنشوف حاجة غريبة جدا في الشارع، خد بالك ومتتحركش من مكانك.",
    "أنا سبت الشغل و راجع دلوقتي على طول، متقلقش عليا خالص.",
    "يا جماعة الخير، الصبر مفتاح الفرج، وكل واحد فينا لازم يعرف إن الأمل موجود.",
    "الكنيسة مليانة ناس جايين يسبحوا ويفرحوا، والترتيل مالي المكان.",
    "كل واحد فينا عنده حكاية، والحكاية دي هي اللي بتخليه يكمل.",
    "بص على السما، شوف النجوم، وافتكر إن اللي خلقها مش هيسيبك.",
]
outdir = Path("/tmp/outk"); outdir.mkdir(exist_ok=True)
total_wall = 0.0
total_audio = 0.0
for i, t in enumerate(texts):
    t0 = time.time()
    ipa = g2p(t)
    t_g2p = time.time() - t0
    t1 = time.time()
    with torch.no_grad():
        audio = model(ipa, voice[len(ipa) - 1])
    t_model = time.time() - t1
    dur = len(audio) / 24000
    wall = t_g2p + t_model
    total_wall += wall; total_audio += dur
    try:
        sf.write(str(outdir / ("scene%d.wav" % (i + 1))), audio.cpu().numpy(), 24000)
    except Exception as e:
        print("save_err", e, flush=True)
    print(json.dumps({"scene": i + 1, "chars": len(t), "audio_s": round(dur, 2),
                      "g2p_s": round(t_g2p, 2), "model_s": round(t_model, 1),
                      "wall_s": round(wall, 1), "rtf": round(wall / max(dur, 0.01), 2)}), flush=True)
print(json.dumps({"total_audio_s": round(total_audio, 1), "total_wall_s": round(total_wall, 1),
                  "per_scene_avg_s": round(total_wall / len(texts), 1),
                  "rtf_avg": round(total_wall / max(total_audio, 0.01), 2)}), flush=True)
print("DONE", flush=True)
