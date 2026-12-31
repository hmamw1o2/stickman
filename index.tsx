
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
import { Character } from "./Character";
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
          swing={swing}
          wave={wave}
          waving={scene.action === "wave"}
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
