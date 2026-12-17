import React from "react";
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Pro } from "./Pro";

export type AnimScene = {
  type: string;
  text: string;
  sub?: string;
  value?: number;
  unit?: string;
  items?: { label: string; value: number }[];
  dur?: number;
  theme?: string;
};
export type AnimProps = { scenes: AnimScene[]; fps?: number; width?: number; height?: number; theme?: string };

const FONT = '"Noto Sans Arabic","Noto Kufi Arabic","Noto Naskh Arabic","DejaVu Sans",sans-serif';
const ACC = "#ff9f45";
const ACC2 = "#4fd1c5";

const fitSize = (t: string, base: number) => {
  const n = String(t || "").length;
  if (n <= 14) return base;
  if (n <= 22) return base * 0.88;
  if (n <= 32) return base * 0.74;
  if (n <= 46) return base * 0.62;
  if (n <= 64) return base * 0.52;
  return base * 0.44;
};

const Words: React.FC<{ text: string; from: number; per: number; size: number; color: string }> = ({ text, from, per, size, color }) => {
  const f = useCurrentFrame();
  const words = String(text || "").split(/\s+/).filter(Boolean);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline", width: "100%", maxWidth: "100%", boxSizing: "border-box", gap: "0.08em 0.28em", direction: "rtl", textAlign: "center" }}>
      {words.map((w, i) => {
        const st = from + i * per;
        const p = interpolate(f, [st, st + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <span key={i} style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * size * 0.32}px)`, color, fontSize: size, fontWeight: 800, lineHeight: 1.3, fontFamily: FONT }}>{w}</span>
        );
      })}
    </div>
  );
};

const Bg: React.FC<{ dark: boolean; accent?: string }> = ({ dark, accent }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = durationInFrames ? f / durationInFrames : 0;
  const dx = Math.sin(t * Math.PI * 2) * 6;
  const dy = Math.cos(t * Math.PI * 2) * 5;
  const a = accent || ACC;
  return (
    <>
      <AbsoluteFill style={{ background: dark ? "linear-gradient(158deg,#080b10 0%,#131a23 52%,#1e2a37 100%)" : "linear-gradient(158deg,#ffffff 0%,#f5f2ec 58%,#eae3d6 100%)" }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${72 + dx}% ${16 + dy}%, ${a}30 0%, rgba(0,0,0,0) 55%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${20 - dx}% ${82 - dy}%, ${ACC2}26 0%, rgba(0,0,0,0) 52%)` }} />
    </>
  );
};

const Kicker: React.FC<{ t?: string; dark: boolean; size: number }> = ({ t, dark, size }) =>
  t ? (
    <div style={{ position: "absolute", top: "7%", width: "100%", textAlign: "center", color: dark ? "rgba(247,243,234,0.62)" : "rgba(18,22,27,0.55)", fontFamily: FONT, fontSize: size, fontWeight: 700, letterSpacing: 1 }}>{t}</div>
  ) : null;

const SceneBody: React.FC<{ s: AnimScene; W: number; H: number }> = ({ s, W, H }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const dark = s.theme !== "light";
  const fg = dark ? "#f7f3ea" : "#10151b";
  const base = Math.round(Math.min(W, H) * 0.086);
  const type = String(s.type || "title").toLowerCase();
  const pad = Math.round(W * 0.08);
  const per = Math.max(2, Math.min(6, Math.round((durationInFrames * 0.4) / Math.max(1, String(s.text || "").split(/\s+/).filter(Boolean).length))));
  const inP = interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  if (type === "stat" || type === "circle" || type === "list" || type === "steps" || type === "compare") return <Pro s={s as any} W={W} H={H} />;

  if (type === "circle") {
    const v = Math.max(0, Math.min(100, Number(s.value || 0)));
    const p = interpolate(f, [0, Math.max(12, Math.min(durationInFrames - 4, 42))], [0, 1], { extrapolateRight: "clamp" });
    const R = Math.min(W, H) * 0.19;
    const circ = 2 * Math.PI * R;
    return (
      <AbsoluteFill>
        <Bg dark={dark} accent={ACC2} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
          <div style={{ position: "relative", width: R * 2.4, height: R * 2.4, display: "flex", justifyContent: "center", alignItems: "center" }}>
            <svg width={R * 2.4} height={R * 2.4} style={{ position: "absolute", transform: "rotate(-90deg)" }}>
              <circle cx={R * 1.2} cy={R * 1.2} r={R} stroke={dark ? "rgba(255,255,255,0.13)" : "rgba(0,0,0,0.09)"} strokeWidth={R * 0.15} fill="none" />
              <circle cx={R * 1.2} cy={R * 1.2} r={R} stroke={ACC2} strokeWidth={R * 0.15} fill="none" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - (v * p) / 100)} />
            </svg>
            <div style={{ direction: "rtl", fontFamily: FONT, fontSize: base * 1.35, fontWeight: 900, color: fg }}>{Math.round(v * p)}{s.unit || "%"}</div>
          </div>
        </AbsoluteFill>
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(H * 0.14), paddingLeft: pad, paddingRight: pad }}>
          <Words text={s.text} from={6} per={per} size={fitSize(s.text, base * 0.66)} color={fg} />
        </AbsoluteFill>
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
      </AbsoluteFill>
    );
  }
  if (type === "compare") {
    const parts = String(s.text || "").split("|");
    const l1 = String((s.items && s.items[0] && s.items[0].label) || parts[0] || "قبل");
    const l2 = String((s.items && s.items[1] && s.items[1].label) || parts[1] || "بعد");
    const v1 = Number((s.items && s.items[0] && s.items[0].value) || 40);
    const v2 = Number((s.items && s.items[1] && s.items[1].value) || 90);
    const mx = Math.max(v1, v2, 1);
    const p = interpolate(f, [0, 26], [0, 1], { extrapolateRight: "clamp" });
    const bw = Math.round(Math.min(W, H) * 0.16);
    return (
      <AbsoluteFill>
        <Bg dark={dark} accent={ACC} />
        <AbsoluteFill style={{ flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: Math.round(W * 0.07), paddingBottom: Math.round(H * 0.3), direction: "rtl" }}>
          {[{ l: l1, v: v1, c: dark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.25)" }, { l: l2, v: v2, c: ACC }].map((b, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: base * 0.6, color: fg }}>{Math.round(b.v * p)}</div>
              <div style={{ width: bw, height: Math.max(10, (b.v / mx) * Math.min(H, W) * 0.34 * p), background: b.c, borderRadius: bw * 0.18 }} />
              <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: base * 0.44, color: fg, direction: "rtl", maxWidth: bw * 2.2, textAlign: "center" }}>{b.l}</div>
            </div>
          ))}
        </AbsoluteFill>
        <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(H * 0.13), paddingLeft: pad, paddingRight: pad }}>
          <Words text={s.sub || ""} from={4} per={per} size={fitSize(s.sub || "", base * 0.6)} color={fg} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  if (type === "steps") {
    const cur = Math.max(1, Math.min(3, Number(s.value || 1)));
    const items = (s.items && s.items.length ? s.items.map((x) => x.label) : String(s.text || "").split("|")).slice(0, 3);
    return (
      <AbsoluteFill>
        <Bg dark={dark} accent={ACC2} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", gap: Math.round(H * 0.05), padding: pad, direction: "rtl" }}>
          {items.map((lab, i) => {
            const on = i + 1 <= cur;
            const o = interpolate(f, [i * 6, i * 6 + 12], [0, 1], { extrapolateRight: "clamp" });
            return (
              <div key={i} style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: Math.round(W * 0.04), opacity: o, transform: `translateX(${(1 - o) * 30}px)` }}>
                <div style={{ width: Math.round(Math.min(W, H) * 0.13), height: Math.round(Math.min(W, H) * 0.13), borderRadius: 999, background: on ? ACC2 : dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)", display: "flex", justifyContent: "center", alignItems: "center", fontFamily: FONT, fontWeight: 900, fontSize: base * 0.55, color: on ? "#06202a" : fg }}>{i + 1}</div>
                <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: fitSize(String(lab), base * 0.62), color: fg, direction: "rtl" }}>{lab}</div>
              </div>
            );
          })}
        </AbsoluteFill>
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
      </AbsoluteFill>
    );
  }
  if (type === "shapes") {
    const R = Math.min(W, H);
    const rot = interpolate(f, [0, Math.max(1, durationInFrames)], [0, 42], { extrapolateRight: "clamp" });
    const grow = interpolate(f, [0, Math.max(10, durationInFrames * 0.5)], [0.82, 1], { extrapolateRight: "clamp" });
    return (
      <AbsoluteFill>
        <Bg dark={dark} accent={ACC} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: Math.round(H * 0.18) }}>
          <div style={{ position: "relative", width: R * 0.72, height: R * 0.72, transform: `scale(${grow}) rotate(${rot}deg)` }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: 999, border: `${Math.max(3, R * 0.012)}px solid ${ACC}55` }} />
            <div style={{ position: "absolute", inset: R * 0.09, borderRadius: 999, border: `${Math.max(2, R * 0.008)}px solid ${ACC2}44` }} />
            <div style={{ position: "absolute", left: "50%", top: "50%", width: R * 0.3, height: R * 0.3, marginLeft: -R * 0.15, marginTop: -R * 0.15, borderRadius: 999, background: `radial-gradient(circle, ${ACC}66 0%, ${ACC}00 72%)` }} />
            <div style={{ position: "absolute", width: R * 0.1, height: R * 0.1, borderRadius: 999, background: ACC, top: -R * 0.05, left: R * 0.31, boxShadow: `0 0 ${R * 0.08}px ${ACC}aa` }} />
          </div>
        </AbsoluteFill>
        <AbsoluteFill style={{ background: "linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.5) 22%, rgba(0,0,0,0) 46%)" }} />
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(H * 0.14), paddingLeft: pad, paddingRight: pad }}>
          <Words text={s.text} from={6} per={per} size={fitSize(s.text, base)} color={fg} />
        </AbsoluteFill>
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
      </AbsoluteFill>
    );
  }
  if (type === "stat") {
    const v = Number(s.value || 0);
    const c = interpolate(f, [8, Math.min(durationInFrames - 20, 58)], [0, v], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const shown = v % 1 === 0 ? Math.round(c).toLocaleString("en-US") : c.toFixed(1);
    const ring = interpolate(f, [6, Math.min(durationInFrames - 15, 70)], [0, 1], { extrapolateRight: "clamp" });
    const R = Math.min(W, H) * 0.27;
    return (
      <AbsoluteFill style={{ opacity: inP }}>
        <Bg dark={dark} />
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
          <svg width={R * 2.4} height={R * 2.4} style={{ position: "absolute" }}>
            <circle cx={R * 1.2} cy={R * 1.2} r={R} stroke={dark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)"} strokeWidth={12} fill="none" />
            <circle cx={R * 1.2} cy={R * 1.2} r={R} stroke={ACC} strokeWidth={12} fill="none" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * R} strokeDashoffset={2 * Math.PI * R * (1 - ring * 0.82)}
              transform={`rotate(-90 ${R * 1.2} ${R * 1.2})`} />
          </svg>
          <div style={{ direction: "rtl", fontFamily: FONT, textAlign: "center" }}>
            <div style={{ color: fg, fontSize: base * 1.7, fontWeight: 800, lineHeight: 1 }}>{shown}<span style={{ fontSize: base * 0.7, color: ACC, marginRight: 8 }}>{s.unit || ""}</span></div>
          </div>
        </AbsoluteFill>
        <div style={{ position: "absolute", bottom: "13%", width: "100%", paddingLeft: pad, paddingRight: pad, textAlign: "center" }}>
          <Words text={s.text} from={10} per={per} size={fitSize(s.text, base * 0.78)} color={fg} />
        </div>
      </AbsoluteFill>
    );
  }

  if (type === "bars") {
    const items = (s.items || []).slice(0, 5);
    const max = Math.max(1, ...items.map((i) => Math.abs(Number(i.value || 0))));
    return (
      <AbsoluteFill style={{ opacity: inP }}>
        <Bg dark={dark} accent={ACC2} />
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "stretch", padding: pad, direction: "rtl" }}>
        <div style={{ marginBottom: Math.round(H * 0.07) }}>
          <Words text={s.text} from={4} per={per} size={fitSize(s.text, base * 0.72)} color={fg} />
        </div>
        <div style={{ direction: "rtl" }}>
          {items.map((it, i) => {
            const st = 12 + i * 7;
            const p = interpolate(f, [st, st + 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            const wpc = (Math.abs(Number(it.value || 0)) / max) * 100 * p;
            return (
              <div key={i} style={{ marginBottom: Math.round(H * 0.022) }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                  <span style={{ color: fg, fontFamily: FONT, fontSize: base * 0.42, fontWeight: 700 }}>{it.label}</span>
                  <span style={{ color: ACC, fontFamily: FONT, fontSize: base * 0.42, fontWeight: 800 }}>{Math.round(Number(it.value || 0) * p)}</span>
                </div>
                <div style={{ height: Math.round(H * 0.022), background: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ width: `${wpc}%`, height: "100%", borderRadius: 99, background: i % 2 ? ACC2 : ACC, marginRight: "auto" }} />
                </div>
              </div>
            );
          })}
        </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (type === "line") {
    const items = (s.items || []).slice(0, 6);
    const vals = items.map((i) => Math.abs(Number(i.value || 0)));
    const max = Math.max(1, ...vals);
    const w = W - pad * 2;
    const h = H * 0.34;
    const pts = vals.map((v, i) => {
      const x = items.length > 1 ? (i / (items.length - 1)) * w : w / 2;
      const y = h - (v / max) * h;
      return [x, y];
    });
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    const draw = interpolate(f, [10, Math.min(durationInFrames - 18, 62)], [0, 1], { extrapolateRight: "clamp" });
    const len = pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) || 1;
    return (
      <AbsoluteFill style={{ opacity: inP }}>
        <Bg dark={dark} accent={ACC2} />
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: pad }}>
        <div style={{ width: "100%", marginBottom: Math.round(H * 0.07) }}>
          <Words text={s.text} from={4} per={per} size={fitSize(s.text, base * 0.7)} color={fg} />
        </div>
        <div style={{ width: "100%" }}>
          <svg width={w} height={h + 20} style={{ overflow: "visible", direction: "ltr" }}>
            <path d={d + ` L${w},${h} L0,${h} Z`} fill={ACC2} opacity={0.12} />
            <path d={d} stroke={ACC2} strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
            {pts.map((p, i) => {
              const on = interpolate(f, [10 + i * 6, 16 + i * 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return <circle key={i} cx={p[0]} cy={p[1]} r={9 * on} fill={ACC} />;
            })}
          </svg>
        </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (type === "list") {
    const items = (s.items || []).slice(0, 4);
    return (
      <AbsoluteFill style={{ opacity: inP }}>
        <Bg dark={dark} />
        <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "stretch", padding: pad, direction: "rtl" }}>
        <div style={{ marginBottom: Math.round(H * 0.07) }}>
          <Words text={s.text} from={4} per={per} size={fitSize(s.text, base * 0.74)} color={fg} />
        </div>
        <div style={{ direction: "rtl" }}>
          {items.map((it, i) => {
            const st = 14 + i * 9;
            const p = spring({ frame: f - st, fps: 30, config: { damping: 200 } });
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: Math.round(H * 0.026), opacity: p, transform: `translateX(${(1 - p) * 40}px)` }}>
                <div style={{ width: base * 0.5, height: base * 0.5, borderRadius: 99, border: `4px solid ${ACC}`, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}>
                  <div style={{ width: base * 0.2, height: base * 0.2, borderRadius: 99, background: ACC }} />
                </div>
                <span style={{ color: fg, fontFamily: FONT, fontSize: base * 0.46, fontWeight: 700 }}>{it.label}</span>
              </div>
            );
          })}
        </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ opacity: inP }}>
      <Bg dark={dark} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ position: "absolute", width: Math.min(W, H) * 0.78, height: Math.min(W, H) * 0.78, borderRadius: 999, background: `radial-gradient(circle, ${ACC}1f 0%, rgba(0,0,0,0) 68%)`, transform: `scale(${1 + Math.sin((f / Math.max(1, durationInFrames)) * Math.PI) * 0.06})` }} />
        <div style={{ position: "absolute", width: Math.min(W, H) * 0.62, height: 3, background: `linear-gradient(90deg, rgba(0,0,0,0) 0%, ${ACC}cc 50%, rgba(0,0,0,0) 100%)`, opacity: inP, transform: `translateY(${Math.min(W, H) * 0.16}px)` }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: pad }}>
        <Words text={s.text} from={8} per={per} size={fitSize(s.text, base)} color={fg} />
      </AbsoluteFill>
      <Kicker t={s.sub} dark={dark} size={Math.round(base * 0.34)} />
    </AbsoluteFill>
  );
};

export const Anim: React.FC<AnimProps> = ({ scenes, width, height }) => {
  const { fps } = useVideoConfig();
  const W = width || 1080;
  const H = height || 1080;
  const list = scenes && scenes.length ? scenes : [{ type: "title", text: "", dur: 4 } as AnimScene];
  let at = 0;
  const placed = list.map((s, i) => {
    const dur = Math.max(1.5, Number(s.dur || 4.2));
    const from = at;
    at += Math.round(dur * fps);
    return { s, from, frames: Math.round(dur * fps), i };
  });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {placed.map((p) => (
        <Sequence key={p.i} from={p.from} durationInFrames={p.frames}>
          <SceneBody s={p.s} W={W} H={H} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
