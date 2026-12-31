
import React from "react";
import {
  AbsoluteFill,
  Composition,
  registerRoot,
  useCurrentFrame,
  useVideoConfig
} from "remotion";
import { Background, Character, STRIDE } from "./Character";
import { FPS, scenes } from "./story";

const Video = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  let start = 0;
  let index = 0;

  for (let i = 0; i < scenes.length; i++) {
    index = i;
    if (frame < start + scenes[i].seconds * FPS) break;
    if (i < scenes.length - 1) start += scenes[i].seconds * FPS;
  }

  const scene = scenes[index];
  const before = scenes[Math.max(0, index - 1)];

  const local = frame - start;
  const t = local / (scene.seconds * FPS);
  const x = scene.from + (scene.to - scene.from) * t;

  // Blend smoothly from the previous pose during the first 0.4 seconds
  const k = Math.min(1, local / 12);
  const e = k * k * (3 - 2 * k);
  const blend = (value: (s: typeof scene) => number) =>
    value(before) + (value(scene) - value(before)) * e;

  const walk = blend((s) => (s.action === "walk" ? 1 : 0));
  const wave = blend((s) => (s.action === "wave" ? 1 : 0));
  const turn = blend((s) =>
    s.action === "walk" ? (s.to > s.from ? 1.2 : -1.2) : 0
  );

  // Steps follow the distance travelled, so the feet don't slide
  const distance = scene.action === "walk"
    ? Math.abs(x - scene.from)
    : Math.abs(before.to - before.from);
  const phase = distance / STRIDE;

  // Smile at first, then sad once the bus has gone
  const mood = index === 2 ? 0.17 - 0.29 * e : 0.17;
  const mouth = scene.action === "wave" && local > 6 && local < 60
    ? 0.35 + 0.5 * Math.abs(Math.sin(local * 0.35))
    : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#bfe3ff" }}>
      <svg width={width} height={height} viewBox="0 0 1920 1080">
        <Background frame={frame} />
        <Character
          frame={frame}
          x={x}
          turn={turn}
          phase={phase}
          walk={walk}
          wave={wave}
          mood={mood}
          mouth={mouth}
        />
      </svg>

      <AbsoluteFill
        style={{
          justifyContent: "flex-end",
          alignItems: "center",
          paddingBottom: 60
        }}
      >
        <div style={{
          fontSize: 64,
          fontFamily: "sans-serif",
          color: "white",
          background: "#000a",
          padding: "12px 32px",
          borderRadius: 16
        }}>
          {scene.text}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const total = scenes.reduce(
  (sum, s) => sum + s.seconds * FPS, 0
);

registerRoot(() => (
  <Composition
    id="Story"
    component={Video}
    durationInFrames={total}
    fps={FPS}
    width={1920}
    height={1080}
  />
));
