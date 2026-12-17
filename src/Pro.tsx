import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

const FONT = '"Noto Sans Arabic","Noto Kufi Arabic","Noto Naskh Arabic","DejaVu Sans",sans-serif';

const P = {
  bg0: "#070b11",
  bg1: "#111a24",
  bg2: "#18242f",
  ink: "#f8f7f3",
  dim: "rgba(248,247,243,0.62)",
  acc: "#f0a13c",
  acc2: "#2fbfae",
  line: "rgba(255,255,255,0.10)",
};

type Scene = {
  type: string;
  text: string;
  sub?: string;
  value?: number;
  unit?: string;
  items?: { label: string; value: number }[];
  variant?: number;
};

const fit = (t: string, base: number) => {
  const n = String(t || "").length;
  if (n <= 14) return base;
  if (n <= 24) return base * 0.86;
  if (n <= 36) return base * 0.72;
  if (n <= 52) return base * 0.6;
  return base * 0.5;
};

const Stage: React.FC<{ children: React.ReactNode; tint?: string }> = ({ children, tint }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = durationInFrames ? f / durationInFrames : 0;
  const drift = Math.sin(t * Math.PI) * 2.5;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(162deg, ${P.bg0} 0%, ${P.bg1} 58%, ${P.bg2} 100%)` }}>
      <AbsoluteFill style={{ background: `radial-gradient(115% 78% at ${76 + drift}% 6%, ${(tint || P.acc)}22 0%, rgba(0,0,0,0) 58%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(90% 60% at ${18 - drift}% 96%, ${P.acc2}18 0%, rgba(0,0,0,0) 62%)` }} />
      {children}
    </AbsoluteFill>
  );
};

const Kicker: React.FC<{ t?: string; size: number; opacity: number }> = ({ t, size, opacity }) =>
  t ? (
    <div style={{ position: "absolute", top: "8%", width: "100%", textAlign: "center", direction: "rtl", color: P.dim, fontFamily: FONT, fontSize: size, fontWeight: 600, letterSpacing: 1.5, opacity }}>{t}</div>
  ) : null;

const Reveal: React.FC<{ delay: number; children: React.ReactNode; y?: number }> = ({ delay, children, y = 26 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sp = spring({ frame: Math.max(0, f - delay), fps, config: { damping: 200, mass: 0.6, stiffness: 110 } });
  return <div style={{ opacity: sp, transform: `translateY(${(1 - sp) * y}px)` }}>{children}</div>;
};

const HeroStat: React.FC<{ s: Scene; W: number; H: number; ring?: boolean }> = ({ s, W, H, ring }) => {
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const v = Math.max(0, Number(s.value || 0));
  const base = Math.round(Math.min(W, H) * 0.075);
  const R = Math.min(W, H) * 0.2;
  const circ = 2 * Math.PI * R;
  const sp = spring({ frame: f, fps, config: { damping: 200, mass: 0.7, stiffness: 90 } });
  const shown = Math.round(v * sp);
  const arc = interpolate(f, [0, Math.max(14, durationInFrames * 0.7)], [0, 1], { extrapolateRight: "clamp" });
  return (
    <Stage tint={P.acc2}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: Math.round(H * 0.16) }}>
        <div style={{ position: "relative", width: R * 2.3, height: R * 2.3, display: "flex", justifyContent: "center", alignItems: "center" }}>
          {ring ? (
            <svg width={R * 2.3} height={R * 2.3} style={{ position: "absolute", transform: "rotate(-90deg)" }}>
              <circle cx={R * 1.15} cy={R * 1.15} r={R} stroke={P.line} strokeWidth={Math.max(6, R * 0.06)} fill="none" />
              <circle cx={R * 1.15} cy={R * 1.15} r={R} stroke={P.acc2} strokeWidth={Math.max(6, R * 0.06)} fill="none" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - (v * arc) / 100)} />
            </svg>
          ) : (
            <div style={{ position: "absolute", width: R * 2.1, height: R * 2.1, borderRadius: 999, background: `radial-gradient(circle, ${P.acc}18 0%, rgba(0,0,0,0) 70%)` }} />
          )}
          <div style={{ direction: "rtl", fontFamily: FONT, fontSize: Math.round(base * 2.1), fontWeight: 900, color: P.ink, lineHeight: 1 }}>{shown}<span style={{ fontSize: Math.round(base * 0.9), color: P.acc, marginRight: 6 }}>{s.unit || ""}</span></div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(H * 0.13), paddingLeft: Math.round(W * 0.09), paddingRight: Math.round(W * 0.09) }}>
        <Reveal delay={10}>
          <div style={{ direction: "rtl", textAlign: "center", fontFamily: FONT, fontSize: fit(s.text, base), fontWeight: 800, color: P.ink, lineHeight: 1.35 }}>{s.text}</div>
        </Reveal>
      </AbsoluteFill>
      <Kicker t={s.sub} size={Math.round(base * 0.42)} opacity={0.9} />
    </Stage>
  );
};

const HeroList: React.FC<{ s: Scene; W: number; H: number }> = ({ s, W, H }) => {
  const base = Math.round(Math.min(W, H) * 0.072);
  const items = (s.items && s.items.length ? s.items.map((x) => x.label) : String(s.text || "").split("|")).slice(0, 3).filter(Boolean);
  return (
    <Stage>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingLeft: Math.round(W * 0.1), paddingRight: Math.round(W * 0.1), gap: Math.round(H * 0.035) }}>
        {items.map((lab, i) => (
          <Reveal key={i} delay={i * 7}>
            <div style={{ display: "flex", flexDirection: "row-reverse", alignItems: "center", gap: Math.round(W * 0.045), direction: "rtl" }}>
              <div style={{ width: Math.round(Math.min(W, H) * 0.11), height: Math.round(Math.min(W, H) * 0.11), borderRadius: 999, border: `2px solid ${i === 0 ? P.acc : P.line}`, background: i === 0 ? `${P.acc}22` : "rgba(255,255,255,0.03)", display: "flex", justifyContent: "center", alignItems: "center", fontFamily: FONT, fontWeight: 900, fontSize: Math.round(base * 0.6), color: i === 0 ? P.acc : P.dim }}>{i + 1}</div>
              <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: fit(String(lab), base), color: P.ink, lineHeight: 1.35 }}>{lab}</div>
            </div>
          </Reveal>
        ))}
      </AbsoluteFill>
      <Kicker t={s.sub} size={Math.round(base * 0.42)} opacity={0.9} />
    </Stage>
  );
};

const HeroCompare: React.FC<{ s: Scene; W: number; H: number }> = ({ s, W, H }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const it = s.items && s.items.length >= 2 ? s.items : [{ label: "قبل", value: 40 }, { label: "بعد", value: 90 }];
  const a = it[0], b = it[1];
  const mx = Math.max(Number(a.value) || 1, Number(b.value) || 1);
  const base = Math.round(Math.min(W, H) * 0.07);
  const bw = Math.round(Math.min(W, H) * 0.17);
  const maxH = Math.round(H * 0.3);
  const g1 = spring({ frame: f, fps, config: { damping: 200, mass: 0.8, stiffness: 80 } });
  const g2 = spring({ frame: Math.max(0, f - 8), fps, config: { damping: 200, mass: 0.8, stiffness: 80 } });
  const bar = (item: { label: string; value: number }, g: number, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: Math.round(base * 0.85), color: P.ink }}>{Math.round(Number(item.value) * g)}</div>
      <div style={{ width: bw, height: Math.max(8, (Number(item.value) / mx) * maxH * g), background: `linear-gradient(180deg, ${color} 0%, ${color}99 100%)`, borderRadius: bw * 0.2, boxShadow: `0 12px 40px ${color}33` }} />
      <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: Math.round(base * 0.55), color: P.dim, direction: "rtl", maxWidth: bw * 2.4, textAlign: "center" }}>{item.label}</div>
    </div>
  );
  return (
    <Stage>
      <AbsoluteFill style={{ flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: Math.round(W * 0.1), paddingBottom: Math.round(H * 0.34), direction: "rtl" }}>
        {bar(a, g1, "rgba(255,255,255,0.34)")}
        {bar(b, g2, P.acc)}
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(H * 0.11), paddingLeft: Math.round(W * 0.09), paddingRight: Math.round(W * 0.09) }}>
        <Reveal delay={6}>
          <div style={{ direction: "rtl", textAlign: "center", fontFamily: FONT, fontSize: fit(s.text || s.sub || "", base), fontWeight: 800, color: P.ink }}>{s.text || s.sub}</div>
        </Reveal>
      </AbsoluteFill>
      <Kicker t={s.sub && s.text ? s.sub : undefined} size={Math.round(base * 0.42)} opacity={0.9} />
    </Stage>
  );
};

export const Pro: React.FC<{ s: Scene; W: number; H: number }> = ({ s, W, H }) => {
  const type = String(s.type || "").toLowerCase();
  if (type === "circle") return <HeroStat s={s} W={W} H={H} ring />;
  if (type === "stat") return <HeroStat s={s} W={W} H={H} />;
  if (type === "list" || type === "steps") return <HeroList s={s} W={W} H={H} />;
  if (type === "compare") return <HeroCompare s={s} W={W} H={H} />;
  return null;
};
