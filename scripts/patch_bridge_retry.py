#!/usr/bin/env python3
"""Add a user-facing failure message to the Flow bridge after 3 failed attempts.

The worker re-queues a failed flow job up to 3 times (log:flowretry / log:flowgiveup).
This patch counts failures per job id inside the bridge and, on the 3rd failure,
sends the user one plain Arabic message instead of failing silently.
Idempotent: running it twice changes nothing.
"""
import io
import shutil
import sys
import time

PATH = "/opt/sagebot-bridge/bridge.js"

HELPER = """
// --- failure notice (3 attempts then one plain message to the user) ---
const FLOWFAILS = {};
async function flowFailNotify(job) {
  try {
    const jid = String((job && job.id) || "");
    if (!jid) return;
    FLOWFAILS[jid] = (FLOWFAILS[jid] || 0) + 1;
    log("flowfail " + jid + " try=" + FLOWFAILS[jid]);
    if (FLOWFAILS[jid] < 3) return;
    delete FLOWFAILS[jid];
    const chat = String((job && job.chat) || "");
    if (!chat || chat === "999000111") return;
    const txt = "معلش، مقدرتش أجهّز الصورة دلوقتي. جرّب تبعتها تاني بعد شوية.";
    const p = JSON.stringify({ chat_id: chat, text: txt });
    await fetch(B + "/t/tg?k=" + TK + "&meth=sendMessage&real=1&p=" + encodeURIComponent(p), { method: "GET", signal: AbortSignal.timeout(15000) });
    log("failnotice sent " + jid);
  } catch (e) {
    log("failnotice err " + (e && e.message || e));
  }
}
// --- end failure notice ---
"""

OLD_FAIL_LINE = "if (!r.ok) await fail(job.id, r.why || 'err');"
NEW_FAIL_LINE = "if (!r.ok) { await fail(job.id, r.why || 'err'); await flowFailNotify(job); }"


def main() -> int:
    src = io.open(PATH, encoding="utf-8").read()
    if "flowFailNotify" in src:
        print("already patched - nothing to do")
        return 0

    lines = src.split("\n")
    anchor = None
    for i, line in enumerate(lines):
        if line.lstrip().startswith("async function fail("):
            anchor = i
            break
    if anchor is None:
        print("FAILED: fail() not found")
        return 2

    fail_line_idx = None
    for i, line in enumerate(lines):
        if OLD_FAIL_LINE in line:
            fail_line_idx = i
            break
    if fail_line_idx is None:
        print("FAILED: failure call not found")
        return 3

    lines[fail_line_idx] = lines[fail_line_idx].replace(OLD_FAIL_LINE, NEW_FAIL_LINE)
    lines.insert(anchor + 1, HELPER)

    backup = PATH + ".bak-notify-" + time.strftime("%Y%m%d-%H%M%S")
    shutil.copy2(PATH, backup)
    io.open(PATH, "w", encoding="utf-8").write("\n".join(lines))
    print("patched ok, backup=" + backup)
    return 0


if __name__ == "__main__":
    sys.exit(main())
