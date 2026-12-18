import React from "react";
import { AbsoluteFill, Img, interpolate, Sequence, useCurrentFrame, useVideoConfig } from "remotion";

export type SceneSpec = { text: string; img?: string; dur?: number; kicker?: string; theme?: string; value?: number; unit?: string; sub?: string };
export type VideoProps = { scenes: SceneSpec[]; fps?: number; width?: number; height?: number; theme?: string; zoom?: boolean };

const upImg = (u: string) => {
  if (!u) return u;
  if (u.indexOf("res.cloudinary.com") < 0 || u.indexOf("/upload/") < 0) return u;
  if (/\/upload\/[a-z]+_/.test(u)) return u;
  return u.replace("/upload/", "/upload/w_2160,h_2160,c_fill,q_auto:best,e_sharpen:60/");
};

const FONT = '"Cairo","Tajawal","IBM Plex Sans Arabic","Noto Sans Arabic","Noto Kufi Arabic",sans-serif';

const fitSize = (t: string, base: number) => {
  const n = String(t || "").length;
  if (n <= 14) return base;
  if (n <= 24) return base * 0.9;
  if (n <= 36) return base * 0.72;
  if (n <= 52) return base * 0.60;
  if (n <= 72) return base * 0.50;
  return base * 0.42;
};

const Words: React.FC<{ text: string; from: number; per: number; size: number; color: string; weight?: number; maxW?: number }> = ({ text, from, per, size, color, weight, maxW }) => {
  const f = useCurrentFrame();
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const budget = Math.max(6, Math.floor((maxW || 900) / Math.max(1, size * 0.58)));
  const lines: { w: string; i: number }[][] = [];
  let cur: { w: string; i: number }[] = [];
  let curLen = 0;
  words.forEach((w, wi) => {
    const add = w.length + (cur.length ? 1 : 0);
    if (cur.length && curLen + add > budget) { lines.push(cur); cur = [{ w, i: wi }]; curLen = w.length; }
    else { cur.push({ w, i: wi }); curLen += add; }
  });
  if (cur.length) lines.push(cur);
  return (
    <div style={{ direction: "rtl", width: "100%", maxWidth: "100%", boxSizing: "border-box", paddingLeft: "6%", paddingRight: "6%" }}>
      {lines.map((ln, li) => (
        <div key={li} style={{ direction: "ltr", textAlign: "center", whiteSpace: "nowrap", width: "100%" }}>
          {ln.slice().reverse().map((it) => {
            const w = it.w, idx = it.i;
            const st = from + idx * per;
            const p = interpolate(f, [st, st + 9], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
            return (
              <span key={w + String(idx)} style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * size * 0.3}px)`, color, fontSize: size, fontWeight: weight || 900, lineHeight: 1.28, fontFamily: FONT, textShadow: "0 4px 24px rgba(0,0,0,0.9), 0 1px 4px rgba(0,0,0,0.8)", margin: "0 0.13em" }}>{w}</span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

const Grade: React.FC = () => (
  <>
    <AbsoluteFill style={{ background: "linear-gradient(200deg, rgba(12,26,38,0.34) 0%, rgba(10,12,16,0.10) 45%, rgba(28,16,6,0.34) 100%)" }} />
    <AbsoluteFill style={{ background: "radial-gradient(120% 90% at 50% 50%, rgba(0,0,0,0) 42%, rgba(0,0,0,0.42) 100%)" }} />
  </>
);

const Glass: React.FC<{ value: number; unit?: string; size: number }> = ({ value, unit, size }) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [0, 16], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ padding: `${Math.round(size * 0.34)}px ${Math.round(size * 0.62)}px`, borderRadius: Math.round(size * 0.42), background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.34)", backdropFilter: "blur(14px)", boxShadow: "0 18px 60px rgba(0,0,0,0.35)", opacity: p, transform: `scale(${0.94 + p * 0.06})` }}>
      <div style={{ direction: "rtl", fontFamily: FONT, fontWeight: 900, color: "#fff", fontSize: Math.round(size * 1.5), lineHeight: 1 }}>{Math.round(value * p)}<span style={{ fontSize: Math.round(size * 0.62), marginRight: 6 }}>{unit || ""}</span></div>
    </div>
  );
};

const SceneView: React.FC<{ s: SceneSpec; width: number; height: number; zoomOn: boolean; index: number }> = ({ s, width, height, zoomOn, index }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const hasImg = !!s.img;
  const kb = zoomOn ? interpolate(f, [0, durationInFrames], [1.18, 1.0]) : 1;
  const panX = zoomOn ? interpolate(f, [0, durationInFrames], [index % 2 ? 2.4 : -2.4, index % 2 ? -2.4 : 2.4]) : 0;
  const fadeIn = interpolate(f, [0, 11], [0, 1], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(f, [durationInFrames - 11, durationInFrames], [1, 0], { extrapolateRight: "clamp" });
  const op = Math.min(fadeIn, fadeOut);
  const base = Math.round(Math.min(width, height) * 0.076);
  const size = fitSize(s.text, base);
  const per = Math.max(2, Math.min(6, Math.round((durationInFrames * 0.4) / Math.max(1, String(s.text || "").split(/\s+/).filter(Boolean).length))));
  const dark = s.theme !== "light";

  if (!hasImg) {
    return (
      <AbsoluteFill style={{ opacity: op }}>
        <AbsoluteFill style={{ background: dark ? "linear-gradient(160deg,#0b1017 0%,#16202b 60%,#22303d 100%)" : "linear-gradient(160deg,#ffffff 0%,#f4f1ea 60%,#e9e2d5 100%)" }} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "stretch", padding: Math.round(width * 0.08), boxSizing: "border-box" }}>
          <Words text={s.text} from={8} per={per} size={size} maxW={Math.round(width * 0.84)} color={dark ? "#f9f7f2" : "#12161b"} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  const hasNum = Number(s.value) > 0;
  return (
    <AbsoluteFill style={{ opacity: op, backgroundColor: "#000" }}>
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Img src={upImg(s.img as string)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${kb}) translateX(${panX}%)` }} />
      </AbsoluteFill>
      <Grade />
      <AbsoluteFill style={{ background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.55) 30%, rgba(0,0,0,0.05) 62%, rgba(0,0,0,0.28) 100%)" }} />
      {hasNum ? (
        <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(height * 0.16) }}>
          <Glass value={Number(s.value)} unit={s.unit} size={base} />
        </AbsoluteFill>
      ) : null}
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "stretch", paddingBottom: Math.round(height * 0.13), boxSizing: "border-box" }}>
        <Words text={s.text} from={6} per={per} size={size} maxW={Math.round(width * 0.84)} color="#ffffff" />
      </AbsoluteFill>
      {s.sub ? (
        <div style={{ position: "absolute", top: Math.round(height * 0.075), width: "100%", textAlign: "center", direction: "rtl", color: "#ffffff", fontFamily: FONT, fontSize: Math.round(base * 0.38), fontWeight: 800, letterSpacing: 1.2, textShadow: "0 3px 16px rgba(0,0,0,0.85)" }}>{s.sub}</div>
      ) : null}
    </AbsoluteFill>
  );
};

export const Video: React.FC<VideoProps> = ({ scenes, width, height, zoom }) => {
  const { fps } = useVideoConfig();
  const W = width || 1080;
  const H = height || 1080;
  const list = scenes && scenes.length ? scenes : [{ text: "", dur: 4 } as SceneSpec];
  let at = 0;
  const placed = list.map((s, i) => {
    const dur = Math.max(1.5, Number(s.dur || 4.5));
    const from = at;
    at += Math.round(dur * fps);
    return { s, from, frames: Math.round(dur * fps), i };
  });
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {placed.map((p) => (
        <Sequence key={p.i} from={p.from} durationInFrames={p.frames}>
          <SceneView s={p.s} width={W} height={H} zoomOn={zoom !== false} index={p.i} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
