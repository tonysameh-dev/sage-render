p='/opt/sagebot-ttsq/ttsq.js'
s=open(p).read()
new='''async function nextItem() {
  try {
    const r = await fetch(B + "/ttsq/next?k=" + TK, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    if (j && j.item) return j.item;
  } catch (e) {}
  try {
    const r2 = await fetch(B + "/t/kvkeys?k=" + TK, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
    const j2 = await r2.json();
    const items = (j2 && j2.items) || [];
    for (const it of items) {
      if (!it || !it.k || it.k.indexOf("ttsq:") !== 0) continue;
      let v = it.v;
      if (!v || !v.status) {
        try {
          const r3 = await fetch(B + "/t/kvget?k=" + TK + "&key=" + encodeURIComponent(it.k), { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
          const j3 = await r3.json();
          v = j3 && j3.value;
        } catch (e) { v = null; }
      }
      if (!v || v.status !== "new") continue;
      const body = Object.assign({}, v, { status: "claimed" });
      await fetch(B + "/t/kvput?k=" + TK + "&name=" + encodeURIComponent(it.k) + "&v=" + encodeURIComponent(JSON.stringify(body)), { headers: { "user-agent": "Mozilla/5.0" } });
      return body;
    }
  } catch (e) {}
  return null;
}
'''
i=s.index('async function nextItem()')
j=s.index('\n}\n', i)+3
s2=s[:i]+new+s[j:]
open(p,'w').write(s2)
print('patched3', len(s), len(s2))
