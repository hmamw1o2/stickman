
import React from "react";
import {
  AbsoluteFill,
  Composition,
  registerRoot,
  useCurrentFrame,
  useVideoConfig
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { FPS, scenes } from "./story";

const Bone = ({ length }: { length: number }) => (
  <mesh position={[0, -length / 2, 0]}>
    <cylinderGeometry args={[0.08, 0.08, length, 16]} />
    <meshStandardMaterial color="#222" />
  </mesh>
);

const Limb = ({
  y, x = 0, z = 0, length
}: {
  y: number; x?: number; z?: number; length: number
}) => (
  <group position={[0, y, 0]} rotation={[x, 0, z]}>
    <Bone length={length} />
  </group>
);

const Video = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  let start = 0;
  let scene = scenes[0];

  for (const s of scenes) {
    scene = s;
    if (frame < start + s.seconds * FPS) break;
    start += s.seconds * FPS;
  }

  const t = (frame - start) / (scene.seconds * FPS);
  const x = scene.from + (scene.to - scene.from) * t;

  const walking = scene.action === "walk";
  const swing = walking ? Math.sin(frame * 0.3) * 0.6 : 0;
  const wave = scene.action === "wave"
    ? 2.5 + Math.sin(frame * 0.4) * 0.4
    : 0.4;
  const turn = walking ? (scene.to > scene.from ? 1.2 : -1.2) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#bfe3ff" }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ position: [0, 0.5, 8], fov: 45 }}
      >
        <ambientLight intensity={1.5} />
        <directionalLight position={[3, 5, 4]} intensity={2} />

        <mesh position={[0, -2.1, 0]}>
          <boxGeometry args={[30, 0.2, 6]} />
          <meshStandardMaterial color="#7bbf6a" />
        </mesh>

        <group position={[x, 0, 0]} rotation={[0, turn, 0]}>
          <mesh position={[0, 1.25, 0]}>
            <sphereGeometry args={[0.45, 32, 32]} />
            <meshStandardMaterial color="#222" />
          </mesh>

          <Limb y={0.9} length={1.5} />
          <Limb y={0.6} x={swing} z={-0.4} length={1.2} />
          <Limb y={0.6} x={-swing} z={wave} length={1.2} />
          <Limb y={-0.6} x={-swing} z={-0.2} length={1.45} />
          <Limb y={-0.6} x={swing} z={0.2} length={1.45} />
        </group>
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
