import React, { useEffect, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";

// Bundled Arabic font so the render looks identical on any machine.
// Cairo (SIL OFL 1.1) is served from public/fonts and registered before drawing.
const FACE = new FontFace(
  "Cairo",
  `url(${staticFile("fonts/Cairo.ttf")}) format("truetype")`,
  { weight: "200 900" }
);

export const Fonts: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [handle] = useState(() => delayRender("loading Cairo font"));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    FACE.load()
      .then((f) => {
        (document.fonts as unknown as { add: (f: FontFace) => void }).add(f);
        if (!cancelled) {
          setReady(true);
          continueRender(handle);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReady(true);
          continueRender(handle);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [handle]);

  return ready ? <>{children}</> : null;
};
