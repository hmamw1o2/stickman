
import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Composition,
  registerRoot,
  useCurrentFrame,
  useVideoConfig
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Character, STRIDE } from "./Character";
import { FPS, scenes } from "./story";

// Soft studio reflections for the glossy surfaces
const Reflections = () => {
  const gl = useThree((state) => state.gl);
  const texture = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const result = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return result;
  }, [gl]);

  return <primitive attach="environment" object={texture} />;
};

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
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ position: [0, 0.5, 8], fov: 45 }}
      >
        <Reflections />
        <ambientLight intensity={0.5} />
        {/* Warm key light and orange rim light from behind */}
        <directionalLight position={[3, 5, 4]} intensity={2} color="#fff1dd" />
        <directionalLight position={[-4, 2, -3]} intensity={3} color="#ff9d4d" />

        <mesh position={[0, -2.1, 0]}>
          <boxGeometry args={[30, 0.2, 6]} />
          <meshStandardMaterial color="#7bbf6a" />
        </mesh>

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
      </ThreeCanvas>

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
