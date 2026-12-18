p='/opt/sagebot-bridge/bridge.js'
s=open(p).read()
lines=s.split('\n')
idx=[k for k,l in enumerate(lines) if l.startswith('async function claim()')]
if not idx:
    print('NO CLAIM LINE'); raise SystemExit(1)
k=idx[0]
new=['async function claim() {',
 '  try {',
 '    const r = await fetch(B + "/flowq/next?key=" + TK, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });',
 '    const j = await r.json();',
 '    if (j && j.item) return j;',
 '  } catch (e) {}',
 '  try {',
 '    const r2 = await fetch(B + "/t/kvkeys?k=" + TK, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });',
 '    const j2 = await r2.json();',
 '    const items = (j2 && j2.items) || [];',
 '    for (const it of items) {',
 '      if (!it || !it.k || it.k.indexOf("gimgq:") !== 0) continue;',
 '      let v = it.v;',
 '      if (!v || !v.status) {',
 '        try {',
 '          const r3 = await fetch(B + "/t/kvget?k=" + TK + "&key=" + encodeURIComponent(it.k), { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });',
 '          const j3 = await r3.json();',
 '          v = j3 && j3.value;',
 '        } catch (e) { v = null; }',
 '      }',
 '      if (!v || v.status !== "new") continue;',
 '      const body = Object.assign({}, v, { status: "claimed" });',
 '      await fetch(B + "/t/kvput?k=" + TK + "&name=" + encodeURIComponent(it.k) + "&v=" + encodeURIComponent(JSON.stringify(body)), { headers: { "user-agent": "Mozilla/5.0" } });',
 '      return { ok: true, item: body };',
 '    }',
 '  } catch (e) {}',
 '  return { ok: false, item: null };',
 '}']
open('/opt/sagebot-bridge/bridge.js.bak-claim','w').write(s)
lines[k:k+1]=new
open(p,'w').write('\n'.join(lines))
print('claim patched at line', k+1)
