p='/opt/sagebot-ttsq/ttsq.js'
s=open(p).read()
ins='''  try {
    const fs = require("fs");
    const pk = "/opt/sagebot-ttsq/pending.txt";
    if (fs.existsSync(pk)) {
      const lines = fs.readFileSync(pk, "utf8").split("\\n").map(function(x){return x.trim();}).filter(Boolean);
      for (const k of lines) {
        const rr = await fetch(B + "/t/kvget?k=" + TK + "&key=" + encodeURIComponent(k), { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
        const jj = await rr.json();
        let v = jj && jj.value;
        if (typeof v === "string") { try { v = JSON.parse(v); } catch (e) { v = null; } }
        if (!v || v.status !== "new") continue;
        const body = Object.assign({}, v, { status: "claimed" });
        await fetch(B + "/t/kvput?k=" + TK + "&name=" + encodeURIComponent(k) + "&v=" + encodeURIComponent(JSON.stringify(body)), { headers: { "user-agent": "Mozilla/5.0" } });
        fs.writeFileSync(pk, lines.filter(function(x){return x !== k;}).join("\\n"));
        return body;
      }
    }
  } catch (e) {}
'''
i=s.index('async function nextItem() {')+len('async function nextItem() {')
s2=s[:i]+'\n'+ins+s[i:]
open(p,'w').write(s2)
print('patched4', len(s), len(s2))
