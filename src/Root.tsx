import { CalculateMetadataFunction, Composition } from "remotion";
import { Video, VideoProps } from "./Video";
import { Anim, AnimProps } from "./Anim";
import { Fonts } from "./Fonts";

const fallback: VideoProps = {
  scenes: [{ text: "اختبار", dur: 4 }],
  fps: 30,
  width: 1080,
  height: 1080,
};

export const calcMeta: CalculateMetadataFunction<VideoProps> = ({ props }) => {
  const fps = Number(props.fps || 30);
  const scenes = props.scenes && props.scenes.length ? props.scenes : fallback.scenes;
  const secs = scenes.reduce((a, s) => a + Math.max(1.5, Number(s.dur || 4.5)), 0);
  return {
    durationInFrames: Math.max(fps, Math.round(secs * fps)),
    fps,
    width: Number(props.width || 1080),
    height: Number(props.height || 1080),
  };
};

const animFallback: AnimProps = {
  scenes: [{ type: "title", text: "اختبار", dur: 4 }],
  fps: 30,
  width: 1080,
  height: 1080,
};

export const calcAnim: CalculateMetadataFunction<AnimProps> = ({ props }) => {
  const fps = Number(props.fps || 30);
  const scenes = props.scenes && props.scenes.length ? props.scenes : animFallback.scenes;
  const secs = scenes.reduce((a, s) => a + Math.max(1.5, Number(s.dur || 4.2)), 0);
  return {
    durationInFrames: Math.max(fps, Math.round(secs * fps)),
    fps,
    width: Number(props.width || 1080),
    height: Number(props.height || 1080),
  };
};

export const RemotionRoot = () => (
  <Fonts>
    <Composition
      id="Main"
      component={Video}
      durationInFrames={120}
      fps={30}
      width={1080}
      height={1080}
      defaultProps={fallback}
      calculateMetadata={calcMeta}
    />
    <Composition
      id="Anim"
      component={Anim}
      durationInFrames={120}
      fps={30}
      width={1080}
      height={1080}
      defaultProps={animFallback}
      calculateMetadata={calcAnim}
    />
  </Fonts>
);
