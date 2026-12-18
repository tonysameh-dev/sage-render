import React from "react";
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type AnimEl = {
  k: string;
  x?: number;
  y?: number;
  size?: number;
  color?: string;
  len?: number;
  w?: number;
  spin?: number[];
  h?: number[];
  base?: number;
  gap?: number;
  x0?: number;
  cols?: number;
  rows?: number;
  cell?: number;
  y0?: number;
  n?: number;
  passes?: number;
  span?: number;
  bands?: number[];
  bars?: number;
  amp?: number;
  period?: number;
  cycles?: number;
  steps?: string[];
  items?: (string | [string, string])[];
  stagger?: number;
  shrink?: number;
  dim?: number;
};

export type AnimScene = {
  type?: string;
  text: string;
  text2?: string;
  sub?: string;
  dur?: number;
  elements?: AnimEl[];
  size?: number;
};

export type AnimProps = {
  scenes: AnimScene[];
  fps?: number;
  width?: number;
  height?: number;
  background?: string;
};

const FONT = '"Noto Sans Arabic","Noto Kufi Arabic","Noto Naskh Arabic","DejaVu Sans",sans-serif';
const CY = "#35d3ff";
const DIM = "#1b6b8a";
const WHITE = "#ffffff";
const BG = "#070d17";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ip = (f: number, a: number, b: number, from: number, to: number) =>
  interpolate(f, [a, b], [from, to], clamp);

/** Shape family from the words, so a scene always moves even when the bot sends only text. */
const KEYWORDS: [string[], AnimEl[]][] = [
  [["نوم", "نايم", "نام", "ليل", "بدري", "غريب"], [
    { k: "glow", x: 830, y: 215, size: 230, color: "#dceeff" },
    { k: "ring", x: 420, y: 430, size: 370, spin: [0, 190] },
    { k: "line", x: 420, y: 430, len: 215, spin: [0, 470], color: WHITE },
  ]],
  [["مخ", "دماغ", "خلايا", "سموم"], [
    { k: "pulse", x: 540, y: 410, size: 250, cycles: 2 },
    { k: "grid", cols: 3, rows: 3, cell: 120, gap: 90, y0: 270, color: "#1f7f9e" },
    { k: "dots", n: 6, y: 300, passes: 2, color: "#ff8a3d" },
  ]],
  [["سائل", "مسار", "بيغسل", "غسيل", "موجات"], [
    { k: "wave", bands: [300, 430, 560], bars: 7, amp: 17 },
    { k: "dots", n: 9, y: 430, passes: 3 },
  ]],
  [["قلة", "تعبان", "تعب", "نقص"], [
    { k: "bars", base: 670, h: [320, 285, 255, 225, 195, 165] },
    { k: "counter", steps: ["100٪", "70٪", "45٪", "30٪"], y: 175 },
  ]],
  [["ذاكر", "ساعة", "زيادة", "فرق"], [
    { k: "grid", cols: 4, rows: 3, cell: 120, gap: 80, y0: 265 },
    { k: "counter", steps: ["2", "4", "6", "8"], y: 135 },
  ]],
];

const DEFAULTS: AnimEl[][] = [
  [{ k: "ring", x: 540, y: 400, size: 330, spin: [0, 160] }, { k: "line", x: 540, y: 400, len: 300, spin: [0, 320] }],
  [{ k: "wave", bands: [320, 460], bars: 6 }, { k: "dots", n: 6, y: 460, passes: 2 }],
  [{ k: "grid", cols: 3, rows: 2, cell: 130, gap: 90, y0: 300 }],
];

const pick = (text: string, idx: number): AnimEl[] => {
  const t = String(text || "");
  let best: AnimEl[] | null = null;
  let score = 0;
  for (const [words, els] of KEYWORDS) {
    let s = 0;
    for (const w of words) if (t.includes(w)) s += w.length >= 4 ? 2 : 1;
    if (s > score) {
      score = s;
      best = els;
    }
  }
  return best || DEFAULTS[idx % DEFAULTS.length];
};

const dot: React.CSSProperties = { position: "absolute", borderRadius: "50%" };

const El: React.FC<{ e: AnimEl; f: number; dur: number; idx: number }> = ({ e, f, dur, idx }) => {
  const frames = dur;
  const color = e.color || CY;
  switch (e.k) {
    case "glow": {
      const size = e.size || 200;
      const p = ip(f, 0, frames * 0.5, 0.72, 1);
      return (
        <div style={{ ...dot, left: (e.x || 540) - size / 2, top: (e.y || 210) - size / 2, width: size, height: size, background: color, transform: `scale(${p})`, opacity: 0.95 }} />
      );
    }
    case "ring": {
      const size = e.size || 360;
      const spin = e.spin || [0, 0];
      const rot = ip(f, 0, frames, spin[0], spin[1]);
      return (
        <div style={{ position: "absolute", left: (e.x || 540) - size / 2, top: (e.y || 420) - size / 2, width: size, height: size, borderRadius: "50%", border: `${Math.max(6, size * 0.055)}px solid ${color}`, transform: `rotate(${rot}deg)`, boxSizing: "border-box" }} />
      );
    }
    case "line": {
      const len = e.len || 330;
      const w = e.w || 6;
      const spin = e.spin || [0, 0];
      const rot = ip(f, 0, frames, spin[0], spin[1]);
      return (
        <div style={{ position: "absolute", left: (e.x || 540) - w / 2, top: (e.y || 430) - len / 2, width: w, height: len, background: color, transform: `rotate(${rot}deg)`, transformOrigin: "50% 50%" }} />
      );
    }
    case "bars": {
      const hs = e.h || [300, 270, 240, 210, 180, 150];
      const base = e.base || 670;
      const bw = e.w || 72;
      const gap = e.gap || 116;
      const x0 = e.x0 || 540 - ((hs.length - 1) * gap) / 2;
      const shrink = e.shrink || 0.42;
      const stag = e.stagger || 0.35;
      return (
        <>
          {hs.map((h, i) => {
            const st = stag * i * 30;
            const k = ip(f, st, st + 27, 1, shrink);
            return (
              <div key={i} style={{ position: "absolute", left: x0 + i * gap - bw / 2, top: base - h * k, width: bw, height: h * k, background: color, borderRadius: 4 }} />
            );
          })}
        </>
      );
    }
    case "grid": {
      const cols = e.cols || 4;
      const rows = e.rows || 3;
      const cell = e.cell || 120;
      const gap = e.gap || 80;
      const x0 = e.x0 || 540 - ((cols - 1) * (cell + gap)) / 2;
      const y0 = e.y0 || 265;
      const stag = e.stagger || 0.13;
      const dim = e.dim ?? 14;
      return (
        <>
          {Array.from({ length: cols * rows }).map((_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const st = stag * i * 30;
            const o = ip(f, st, st + 8, dim, 100);
            return (
              <div key={i} style={{ position: "absolute", left: x0 + c * (cell + gap) - cell / 2, top: y0 + r * (cell + gap), width: cell, height: cell, background: color, opacity: o / 100, borderRadius: 6 }} />
            );
          })}
        </>
      );
    }
    case "dots": {
      const n = e.n || 9;
      const y = e.y || 430;
      const x0 = e.x0 ?? -40;
      const x1 = e.x0 !== undefined ? x0 + 1160 : 1120;
      const size = e.size || 22;
      const passes = e.passes || 3;
      const span = (e.span || 1.0) * 30;
      const gap = (e.span ? 0.12 : 0.12) * 30;
      return (
        <>
          {Array.from({ length: passes }).map((_, rep) =>
            Array.from({ length: n }).map((__, i) => {
              const st = gap * i + rep * span;
              const p = ip(f, st, st + span, 0, 1);
              const o = Math.min(ip(f, st, st + 3, 0, 1), ip(f, st + span - 3, st + span, 1, 0));
              if (f < st || f > st + span) return null;
              return <div key={`${rep}-${i}`} style={{ ...dot, left: x0 + (x1 - x0) * p, top: y - size / 2, width: size, height: size, background: color, opacity: o }} />;
            })
          )}
        </>
      );
    }
    case "wave": {
      const bands = e.bands || [300, 430, 560];
      const cnt = e.bars || 7;
      const amp = e.amp || 17;
      const period = (e.period || 0.85) * 30;
      const bw = e.w || 110;
      const hh = typeof (e as unknown as { h?: unknown }).h === "number" ? ((e as unknown as { h: number }).h) : 9;
      const gap = e.gap || 145;
      return (
        <>
          {bands.map((yy, bi) =>
            Array.from({ length: cnt }).map((_, i) => {
              const ph = 0.16 * ((i + bi) % 3) * 30;
              const dy = Math.sin(((f + ph) / period) * Math.PI * 2) * amp;
              return (
                <div key={`${bi}-${i}`} style={{ position: "absolute", left: 100 + i * gap - bw / 2, top: yy + dy - hh / 2, width: bw, height: hh, background: bi === Math.floor(bands.length / 2) ? CY : DIM, borderRadius: 4 }} />
              );
            })
          )}
        </>
      );
    }
    case "pulse": {
      const cycles = e.cycles || 2;
      const size = e.size || 250;
      const per = (e.period || 1.3) * 30;
      return (
        <>
          {Array.from({ length: cycles }).map((_, i) => {
            const st = i * per;
            if (f < st || f > st + per) return null;
            const p = ip(f, st, st + per, 0.3, 2.0);
            const o = ip(f, st, st + per, 0.8, 0);
            return <div key={i} style={{ position: "absolute", left: (e.x || 540) - size / 2, top: (e.y || 410) - size / 2, width: size, height: size, borderRadius: "50%", border: `8px solid ${color}`, transform: `scale(${p})`, opacity: o, boxSizing: "border-box" }} />;
          })}
        </>
      );
    }
    case "counter": {
      const steps = e.steps || [];
      const per = frames / Math.max(1, steps.length);
      const i = Math.min(steps.length - 1, Math.floor(f / per));
      const lab = steps[i] || "";
      const o = Math.min(ip(f, i * per, i * per + 3, 0, 1), ip(f, i * per + per - 3, i * per + per, 1, 0));
      return (
        <div style={{ position: "absolute", left: 0, width: "100%", top: (e.y || 175) - 70, textAlign: "center", direction: "ltr", fontFamily: FONT, fontWeight: 900, fontSize: e.size || 132, color: e.color || WHITE, opacity: o }}>{lab}</div>
      );
    }
    default:
      return null;
  }
};

const splitTwo = (text: string, forced?: string): [string, string] => {
  const t = String(text || "").trim();
  if (forced) return [t, forced];
  if (t.length <= 24) return [t, ""];
  const w = t.split(" ");
  if (w.length < 3) return [t, ""];
  let best: [string, string] = [t, ""];
  let bestDiff = 1e9;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(" ");
    const b = w.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (d < bestDiff) {
      bestDiff = d;
      best = [a, b];
    }
  }
  return best;
};

const Scene: React.FC<{ s: AnimScene; idx: number }> = ({ s, idx }) => {
  const f = useCurrentFrame();
  const { fps, height, width } = useVideoConfig();
  const dur = Math.max(1, Math.round(Number(s.dur || 3) * fps));
  const els = s.elements && s.elements.length ? s.elements : pick(s.text, idx);
  const [l1, l2] = splitTwo(s.text, s.text2);
  const longest = Math.max(l1.length, l2.length, 8);
  const size = s.size || Math.min(width * 0.062, (width * 0.84) / (longest * 0.52));
  const ty = height - (l2 ? 250 : 224);
  const fadeIn = ip(f, 0, 8, 0, 1);
  const fadeOut = ip(f, dur - 7, dur, 1, 0);
  const capOpacity = Math.min(fadeIn, fadeOut);
  const capStyle: React.CSSProperties = {
    position: "absolute", left: 0, width: "100%", textAlign: "center", direction: "rtl",
    fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.42, color: WHITE,
    textShadow: "0 3px 16px rgba(0,0,0,0.9), 0 1px 4px rgba(0,0,0,0.8)",
    opacity: capOpacity, padding: "0 48px", boxSizing: "border-box",
  };
  return (
    <AbsoluteFill style={{ background: BG }}>
      {els.map((e, i) => (
        <El key={i} e={e} f={f} dur={dur} idx={idx} />
      ))}
      <div style={{ ...capStyle, top: ty - size }}>{l1}</div>
      {l2 ? <div style={{ ...capStyle, top: ty - size + size * 1.42 }}>{l2}</div> : null}
    </AbsoluteFill>
  );
};

export const Anim: React.FC<AnimProps> = ({ scenes }) => {
  const { fps } = useVideoConfig();
  const list = scenes && scenes.length ? scenes : [{ text: "اختبار", dur: 3 }];
  let start = 0;
  return (
    <AbsoluteFill style={{ background: BG }}>
      {list.map((s, i) => {
        const dur = Math.max(1, Math.round(Number(s.dur || 3) * fps));
        const from = start;
        start += dur;
        return (
          <Sequence key={i} from={from} durationInFrames={dur} name={`scene-${i + 1}`}>
            <Scene s={s} idx={i} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
