import React, { useMemo } from "react";
import * as THREE from "three";

// Change these two to recolour the character
const HEAD_COLOR = "#eef0f4";
const BODY_COLOR = "#0c0c0f";

const DOWN = new THREE.Vector3(0, -1, 0);
const HEAD_R = 0.5;

const Gloss = ({ color = BODY_COLOR }: { color?: string }) => (
  <meshPhysicalMaterial
    color={color}
    roughness={0.25}
    clearcoat={1}
    clearcoatRoughness={0.12}
  />
);

type V = [number, number, number];

const Ball = ({ at, r, scale }: { at: V; r: number; scale?: V }) => (
  <mesh position={at} scale={scale}>
    <sphereGeometry args={[r, 32, 24]} />
    <Gloss />
  </mesh>
);

// A smooth, bendable tube from start to end, pulled toward bend
const Flex = ({
  start = [0, 0, 0], bend, end, radius
}: {
  start?: V; bend: V; end: V; radius: number
}) => {
  const curve = useMemo(
    () => new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...start),
      new THREE.Vector3(...bend),
      new THREE.Vector3(...end)
    ),
    [...start, ...bend, ...end]
  );

  return (
    <>
      <mesh>
        <tubeGeometry args={[curve, 32, radius, 16]} />
        <Gloss />
      </mesh>
      <Ball at={start} r={radius} />
      <Ball at={end} r={radius} />
    </>
  );
};

// Rounded glove-like hand, fingers pointing along local -Y
const Hand = ({ thumb }: { thumb: number }) => (
  <group>
    <Ball at={[0, -0.08, 0]} r={0.11} scale={[1, 1.1, 0.65]} />
    {[-0.5, 0, 0.5, thumb * 1.35].map((angle, i) => (
      <group key={i} position={[0, -0.08, 0]} rotation={[0, 0, angle]}>
        <mesh position={[0, -0.13, 0]}>
          <capsuleGeometry args={[0.032, 0.09, 8, 16]} />
          <Gloss />
        </mesh>
      </group>
    ))}
  </group>
);

const Arm = ({
  x, z, bend, end, thumb
}: {
  x: number; z: number; bend: V; end: V; thumb: number
}) => {
  // Point the hand the same way the end of the arm is heading
  const aim = new THREE.Quaternion().setFromUnitVectors(
    DOWN,
    new THREE.Vector3(...end).sub(new THREE.Vector3(...bend)).normalize()
  );

  return (
    <group position={[0, 0.6, 0]} rotation={[x, 0, z]}>
      <Flex bend={bend} end={end} radius={0.055} />
      <group position={end} quaternion={aim}>
        <Hand thumb={thumb} />
      </group>
    </group>
  );
};

const Leg = ({ x, z, side }: { x: number; z: number; side: number }) => (
  <group position={[0, -0.6, 0]} rotation={[x, 0, z]}>
    <Flex bend={[side * 0.08, -0.7, 0.14]} end={[0, -1.45, 0]} radius={0.065} />
    {/* Undo the leg rotation so the foot stays flat on the ground */}
    <group position={[0, -1.45, 0]}>
      <group rotation={[-x, 0, -z, "ZYX"]}>
        <Ball at={[side * 0.02, 0, 0.1]} r={0.13} scale={[0.95, 0.6, 1.7]} />
      </group>
    </group>
  </group>
);

const Face = ({ blink }: { blink: boolean }) => {
  const smile = useMemo(() => {
    const points = Array.from({ length: 21 }, (_, i) => {
      const u = i / 10 - 1;
      const yaw = u * 0.42;
      const pitch = -0.38 + u * u * 0.17;
      return new THREE.Vector3(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch)
      ).multiplyScalar(HEAD_R + 0.004);
    });
    return new THREE.CatmullRomCurve3(points);
  }, []);

  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} rotation={[-0.12, side * 0.34, 0]}>
          <mesh
            position={[0, 0, HEAD_R - 0.01]}
            scale={[0.72, blink ? 0.12 : 1.15, 0.3]}
          >
            <sphereGeometry args={[0.115, 32, 24]} />
            <Gloss color="#050506" />
          </mesh>
        </group>
      ))}
      <mesh>
        <tubeGeometry args={[smile, 40, 0.018, 12]} />
        <Gloss color="#050506" />
      </mesh>
      {[0, 1].map((t) => (
        <mesh key={t} position={smile.getPoint(t)}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <Gloss color="#050506" />
        </mesh>
      ))}
    </>
  );
};

export const Character = ({
  frame, x, turn, swing, wave, waving
}: {
  frame: number;
  x: number;
  turn: number;
  swing: number;
  wave: number;
  waving: boolean;
}) => {
  // Lower or raise the body so the feet stay on the ground
  const lift = -1.322 + 1.421 * Math.cos(swing);
  const blink = frame % 90 > 84;
  const tilt = waving ? 0.08 + Math.sin(frame * 0.2) * 0.05 : 0;

  return (
    <group position={[x, 0, 0]}>
      {/* Soft contact shadow */}
      <mesh position={[0, -1.995, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.65, 48]} />
        <meshBasicMaterial color="#000" transparent opacity={0.25} />
      </mesh>

      <group position={[0, lift, 0]} rotation={[0, turn, 0]}>
        {/* The head turns slightly back toward the camera */}
        <group position={[0, 1.34, 0]} rotation={[0, -turn * 0.35, tilt]}>
          <mesh>
            <sphereGeometry args={[HEAD_R, 64, 48]} />
            <Gloss color={HEAD_COLOR} />
          </mesh>
          <Face blink={blink} />
        </group>

        <Flex
          start={[0, 0.86, 0]}
          bend={[0, 0.1, -0.09]}
          end={[0, -0.6, 0]}
          radius={0.085}
        />

        <Arm
          x={swing}
          z={-0.4}
          bend={[-0.28, -0.6, -0.1]}
          end={[-0.12, -1.2, 0]}
          thumb={1}
        />
        <Arm
          x={-swing}
          z={wave}
          bend={waving ? [-0.32, -0.6, 0] : [0.26, -0.6, -0.1]}
          end={waving ? [-0.35, -1.2, 0] : [0.12, -1.2, 0]}
          thumb={-1}
        />

        <Leg x={-swing} z={-0.2} side={-1} />
        <Leg x={swing} z={0.2} side={1} />
      </group>
    </group>
  );
};
