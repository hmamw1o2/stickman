
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Composition,
  registerRoot,
  useCurrentFrame,
  useVideoConfig
} from "remotion";
import { Background, Character, STRIDE } from "./Character";
import { FPS, scenes } from "./story";
import { makeSoundtrack } from "./sound";

const INK = "#141414";

// 0 → 1 smoothly between two frames
const move = (frame: number, from: number, to: number) => {
  const k = Math.min(1, Math.max(0, (frame - from) / (to - from)));
  return k * k * (3 - 2 * k);
};

const Bus = ({ frame, leaveAt }: { frame: number; leaveAt: number }) => {
  // Waits at the stop, then speeds off to the right
  const k = Math.min(1, Math.max(0, (frame - leaveAt) / 45));
  const x = 1180 + 800 * k * k;
  const spin = (x - 1180) * 0.62;
  const shake = k < 1 ? Math.sin(frame * 1.7) * 2 : 0;

  return (
    <g transform={`translate(${x} 1000) scale(2.1) translate(0 -1000)`}>
      {/* Exhaust puffs */}
      {k > 0 && k < 1 && [0, 1, 2].map((i) => {
        const a = ((frame + i * 5) % 15) / 15;
        return (
          <circle key={i} cx={-20 - a * 130} cy={940 - a * 45} r={14 + a * 28}
            fill="#eef0f3" stroke={INK} strokeWidth={5} opacity={1 - a} />
        );
      })}
      <g transform={`translate(0 ${shake})`}>
        <rect x={0} y={660} width={600} height={285} rx={46} fill="#f6b51e" stroke={INK} strokeWidth={10} />
        {[34, 164, 294].map((w) => (
          <rect key={w} x={w} y={695} width={108} height={105} rx={14} fill="#bfe8ff" stroke={INK} strokeWidth={8} />
        ))}
        <rect x={430} y={695} width={135} height={225} rx={14} fill="#bfe8ff" stroke={INK} strokeWidth={8} />
        <path d="M497,700 V915" stroke={INK} strokeWidth={6} />
        <rect x={5} y={825} width={420} height={30} fill="#d9552c" stroke={INK} strokeWidth={6} />
        <circle cx={588} cy={885} r={15} fill="#fff3a8" stroke={INK} strokeWidth={6} />
      </g>
      {[125, 440].map((w) => (
        <g key={w} transform={`translate(${w} 945) rotate(${spin})`}>
          <circle r={55} fill={INK} />
          <circle r={23} fill="#cfd3da" />
          <path d="M-23,0 H23 M0,-23 V23" stroke={INK} strokeWidth={6} />
        </g>
      ))}
    </g>
  );
};

// The bus leaves shortly after Sam starts calling
const BUS_LEAVES = scenes[0].seconds * FPS + 46;
let soundtrack = "";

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

  // Camera: close up while Sam calls, and again once the bus has gone
  soundtrack = soundtrack || makeSoundtrack(BUS_LEAVES);
  const second = scenes[0].seconds * FPS;
  const third = second + scenes[1].seconds * FPS;
  const callZoom = move(frame, second + 8, second + 24) - move(frame, second + 38, second + 52);
  const sadZoom = move(frame, third + 30, third + 66);
  const zoom = 1 + 0.55 * callZoom + 0.45 * sadZoom;
  const samX = 960 + x * 163;
  const focusX = Math.min(1920 - 960 / zoom, Math.max(960 / zoom, samX));
  const focusY = 540 - 60 * Math.min(1, (zoom - 1) * 3);

  return (
    <AbsoluteFill style={{ backgroundColor: "#bfe3ff" }}>
      <Audio src={soundtrack} />
      <svg width={width} height={height} viewBox="0 0 1920 1080">
        <g transform={`translate(960 540) scale(${zoom}) translate(${-focusX} ${-focusY})`}>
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
        <Bus frame={frame} leaveAt={BUS_LEAVES} />
        </g>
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
          background: "#141414",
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
