"""Gemini-TTS voices for a whole video in one request, then split per scene at pauses.

One call per video (fewest requests). The returned audio is split at its internal
silences: N scenes -> N-1 internal pauses. Each scene's duration becomes the length
of its own audio segment plus a small margin, so no scene sits in silence.

If the audio does not have exactly N-1 internal pauses, the split is not trusted:
the script falls back to one request per scene (rotating projects) and says so.
"""
import base64
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
import wave

MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
VOICE = os.environ.get("GEMINI_TTS_VOICE", "Charon")
PAD = float(os.environ.get("SCENE_PAD", "0.25"))
LEAD = float(os.environ.get("GEMINI_LEAD", "0.1"))
OUT_DIR = os.environ.get("VOICE_DIR", "voices")
KEYS = [k.strip() for k in (os.environ.get("GEMINI_KEYS") or "").split(",") if k.strip()]

props = json.load(open("props.json", encoding="utf-8"))
scenes = props["scenes"]
os.makedirs(OUT_DIR, exist_ok=True)
state_path = os.path.join(OUT_DIR, "key_index.txt")


def next_key():
    """Rotate projects so each one stays inside its daily/minute quota."""
    idx = 0
    if os.path.exists(state_path):
        try:
            idx = int(open(state_path).read().strip() or 0)
        except Exception:
            idx = 0
    key = KEYS[idx % len(KEYS)]
    open(state_path, "w").write(str((idx + 1) % len(KEYS)))
    return key


def synth(text, key=None):
    key = key or next_key()
    body = json.dumps({
        "contents": [{"parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}},
        },
    }).encode()
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent",
        data=body, method="POST",
        headers={"x-goog-api-key": key, "content-type": "application/json"},
    )
    last = None
    for attempt in range(3):
        try:
            d = json.load(urllib.request.urlopen(req, timeout=180))
            pcm = base64.b64decode(d["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
            return pcm, d.get("usageMetadata", {})
        except Exception as e:
            last = e
            time.sleep(2 + attempt * 3)
    raise RuntimeError("tts-failed: %s" % last)


def write_wav(path, pcm, sr=24000):
    w = wave.open(path, "wb")
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(sr)
    w.writeframes(pcm)
    w.close()


def duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def silences(path, noise="-35dB", min_len=0.15):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af",
                        f"silencedetect=n={noise}:d={min_len}", "-f", "null", "-"],
                       capture_output=True, text=True)
    txt = r.stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", txt)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", txt)]
    pairs = []
    for i, s in enumerate(starts):
        e = ends[i] if i < len(ends) else None
        pairs.append((s, e))
    return pairs


def trim(src, dst):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af",
                    "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,"
                    "areverse,"
                    "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB,"
                    "areverse",
                    "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", dst], check=True)


def set_durs(durs, how):
    total = 0.0
    for i, s in enumerate(scenes):
        s["dur"] = round(max(1.2, durs[i] + PAD), 2)
        s["audio"] = round(durs[i], 2)
        total += s["dur"]
    props["scenes"] = scenes
    json.dump(props, open("props.json", "w", encoding="utf-8"), ensure_ascii=False)
    print("voices (%s): scenes=%d audio_total=%.2fs video_total=%.2fs pad=%.2fs"
          % (how, len(scenes), sum(durs), total, PAD), flush=True)
    for i, d in enumerate(durs):
        print("  scene %d audio=%.2fs dur=%.2fs" % (i, d, scenes[i]["dur"]), flush=True)


texts = [(s.get("text") or "").strip() for s in scenes]
n = len(texts)
full = "[لهجة مصرية] " + "، ".join(texts) + "."

used_single = False
if n > 1:
    try:
        pcm, usage = synth(full)
        write_wav("full.wav", pcm)
        total = duration("full.wav")
        sil = silences("full.wav")
        inner = [p for p in sil if p[1] is not None and p[0] > 0.35 and p[1] < total - 0.35]
        print("single request: %.2fs, pauses=%d (need %d), usage=%s"
              % (total, len(inner), n - 1, usage), flush=True)
        if len(inner) >= n - 1:
            mids = [round((a + b) / 2, 3) for a, b in inner]
            chars = [len(t) for t in texts]
            tot_c = sum(chars) or 1
            exp, acc = [], 0.0
            for c in chars[:-1]:
                acc += c
                exp.append(acc / tot_c * total)
            chosen, last = [], 0.0
            for e in exp:
                pool = [m for m in mids if m > last + 0.2]
                if not pool:
                    chosen = []
                    break
                pick = min(pool, key=lambda m: abs(m - e))
                chosen.append(pick)
                last = pick
            if chosen and len(chosen) == n - 1:
                cuts = [0.0] + chosen + [total]
            durs = []
            for i in range(n):
                seg = os.path.join(OUT_DIR, "seg%d.wav" % i)
                subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "full.wav",
                                "-ss", str(cuts[i]), "-to", str(cuts[i + 1]),
                                "-c:a", "pcm_s16le", seg], check=True)
                trim(seg, os.path.join(OUT_DIR, "a%d.wav" % i))
                os.remove(seg)
                durs.append(duration(os.path.join(OUT_DIR, "a%d.wav" % i)))
            # sanity: speaking rate per scene should be close to the average
            rates = [(len(texts[i]), durs[i]) for i in range(n)]
            avg = sum(c for c, _ in rates) / max(0.01, sum(d for _, d in rates))
            bad = [i for i, (c, d) in enumerate(rates) if abs((c / max(0.01, d)) - avg) / avg > 0.35]
            print("  rate chars/sec per scene: %s (avg %.1f)"
                  % ([round(c / max(0.01, d), 1) for c, d in rates], avg), flush=True)
            if bad:
                print("  SPLIT-SUSPECT scenes: %s -> falling back" % bad, flush=True)
            else:
                used_single = True
                set_durs(durs, "single-request")
    except Exception as e:
        print("single request failed: %s" % e, flush=True)

if not used_single:
    print("fallback: one request per scene (project rotation)", flush=True)
    durs = []
    for i, t in enumerate(texts):
        pcm, usage = synth("[لهجة مصرية] " + t + ".")
        raw = os.path.join(OUT_DIR, "raw%d.wav" % i)
        write_wav(raw, pcm)
        trim(raw, os.path.join(OUT_DIR, "a%d.wav" % i))
        os.remove(raw)
        durs.append(duration(os.path.join(OUT_DIR, "a%d.wav" % i)))
        print("  scene %d %.2fs usage=%s" % (i, durs[-1], usage), flush=True)
        time.sleep(21)
    set_durs(durs, "per-scene")
