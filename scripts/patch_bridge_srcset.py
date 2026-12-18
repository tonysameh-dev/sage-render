p='/opt/sagebot-bridge/bridge.js'
s=open(p).read()
lines=s.split('\n')
idx=[k for k,l in enumerate(lines) if l.startswith('const SRC_FN')]
if not idx:
    print('NO SRC_FN LINE'); raise SystemExit(1)
k=idx[0]
new=['const SRC_FN = () => Array.from(document.querySelectorAll("img")).map(function(i){',
     '  var ss = i.getAttribute("srcset") || "";',
     '  var cands = ss.split(",").map(function(x){ return x.trim(); }).filter(Boolean).map(function(x){',
     '    var pp = x.split(/\\s+/);',
     '    var w = parseInt(String(pp[1] || "0").replace(/[^0-9]/g, ""), 10) || 0;',
     '    return { u: pp[0], w: w };',
     '  }).filter(function(c){ return c.u && c.u.indexOf("flow.google.com/") >= 0; });',
     '  if (cands.length) { cands.sort(function(a,b){ return b.w - a.w; }); return cands[0].u; }',
     '  return i.currentSrc || i.src || "";',
     '}).filter(function(u){ return u.indexOf("flow.google.com/") >= 0; });']
open('/opt/sagebot-bridge/bridge.js.bak-srcset','w').write(s)
lines[k:k+1]=new
open(p,'w').write('\n'.join(lines))
print('srcset replaced line', k+1)
