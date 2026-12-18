p='/opt/sagebot-bridge/bridge.js'
s=open(p).read()
i=s.index('const SRC_FN')
j=s.index("filter(u => u.indexOf('flow.google.com/') >= 0)", i)+len("filter(u => u.indexOf('flow.google.com/') >= 0);")
old=s[i:j]
new='''const SRC_FN = () => Array.from(document.querySelectorAll('img')).map(i => {
  const ss = i.getAttribute('srcset') || '';
  const cands = ss.split(',').map(x => x.trim()).filter(Boolean).map(x => {
    const p = x.split(/\\s+/);
    const w = parseInt(String(p[1] || '0').replace(/[^0-9]/g, ''), 10) || 0;
    return { u: p[0], w: w };
  }).filter(c => c.u && c.u.indexOf('flow.google.com/') >= 0);
  if (cands.length) { cands.sort((a, b) => b.w - a.w); return cands[0].u; }
  return i.currentSrc || i.src || '';
}).filter(u => u.indexOf('flow.google.com/') >= 0);'''
open('/opt/sagebot-bridge/bridge.js.bak-srcset','w').write(s)
s2=s[:i]+new+s[j:]
open(p,'w').write(s2)
print('srcset patched', len(old), '->', len(new))
