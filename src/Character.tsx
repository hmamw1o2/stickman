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

// ---- POSE START ----
type V = [number, number, number];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixV = (a: V, b: V, t: number): V =>
  [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ease = (t: number) => t * t * (3 - 2 * t);

// Finds the knee or elbow, bending toward the "pole" direction
const joint = (root: V, target: V, len: number, pole: V): [V, V] => {
  let d: V = [target[0] - root[0], target[1] - root[1], target[2] - root[2]];
  const dist = Math.hypot(...d);
  const reach = Math.min(dist, len * 1.999);
  d = [d[0] / dist, d[1] / dist, d[2] / dist];
  const end: V = [root[0] + d[0] * reach, root[1] + d[1] * reach, root[2] + d[2] * reach];
  const dot = pole[0] * d[0] + pole[1] * d[1] + pole[2] * d[2];
  const p: V = [pole[0] - d[0] * dot, pole[1] - d[1] * dot, pole[2] - d[2] * dot];
  const n = Math.hypot(...p) || 1;
  const h = Math.sqrt(Math.max(0, len * len - (reach / 2) ** 2));
  return [
    [
      (root[0] + end[0]) / 2 + (p[0] / n) * h,
      (root[1] + end[1]) / 2 + (p[1] / n) * h,
      (root[2] + end[2]) / 2 + (p[2] / n) * h
    ],
    end
  ];
};

// Distance covered by one full walk cycle (two steps)
export const STRIDE = 1.45;
const STANCE = 0.6;
const GROUND = -1.922;
const LEG = 0.7;
const ARM = 0.62;

// One foot: planted while on the ground, then lifted and swung forward
const step = (phase: number) => {
  const p = ((phase % 1) + 1) % 1;
  const reach = (STANCE * STRIDE) / 2;
  if (p < STANCE) {
    return { z: reach - (p / STANCE) * reach * 2, lift: 0 };
  }
  const u = (p - STANCE) / (1 - STANCE);
  return { z: -reach + ease(u) * reach * 2, lift: Math.sin(Math.PI * u) };
};

export const getPose = (frame: number, phase: number, walk: number, wave: number) => {
  const hipY =
    -0.6 +
    walk * -0.035 * Math.cos(phase * Math.PI * 4) +
    wave * -0.04 * Math.abs(Math.sin(frame * 0.2)) +
    (1 - walk) * 0.012 * Math.sin(frame * 0.1);

  const legs = [-1, 1].map((side) => {
    const s = step(side === 1 ? phase : phase + 0.5);
    const hip: V = [side * 0.04, hipY, 0];
    const target = mixV(
      [side * 0.25, GROUND, 0],
      [side * 0.13, GROUND + s.lift * 0.22, s.z],
      walk
    );
    const [knee, ankle] = joint(hip, target, LEG, [side * 0.2, 0, 1]);
    return { side, hip, knee, ankle, toe: walk * s.lift * 0.45 };
  });

  // Arms are measured from the upper body, which leans from the hips
  const arms = [-1, 1].map((side) => {
    const shoulder: V = [0, 0.6, 0];
    const idle = joint(shoulder, [side * 0.52, -0.5, 0.05], ARM, [side, 0, -0.4]);
    const forward = -side * Math.cos(phase * Math.PI * 2);
    const moving = joint(
      shoulder,
      [side * 0.3, -0.5 + Math.abs(forward) * 0.12, forward * 0.45],
      ARM,
      [side * 0.4, 0, -1]
    );
    let elbow = mixV(idle[0], moving[0], walk);
    let hand = mixV(idle[1], moving[1], walk);

    // Only the right arm waves: the elbow stays out, the forearm swings
    if (side === 1) {
      const up: V = [ARM * 0.996, 0.6 + ARM * 0.09, 0.05];
      const a = 0.52 + 0.36 * Math.sin(frame * 0.4);
      const top: V = [up[0] + Math.sin(a) * ARM, up[1] + Math.cos(a) * ARM, 0.2];
      elbow = mixV(elbow, up, wave);
      hand = mixV(hand, top, wave);
    }
    return { side, shoulder, elbow, hand };
  });

  return { hipY, legs, arms };
};
// ---- POSE END ----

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

// A soft, rubber-hose limb that passes through its knee or elbow
const Limb = ({ a, joint, b, radius }: { a: V; joint: V; b: V; radius: number }) => (
  <Flex
    start={a}
    bend={[0, 1, 2].map((i) => 2 * joint[i] - (a[i] + b[i]) / 2) as V}
    end={b}
    radius={radius}
  />
);

const Arm = ({ side, shoulder, elbow, hand }: { side: number; shoulder: V; elbow: V; hand: V }) => {
  // Point the hand the same way as the forearm
  const aim = new THREE.Quaternion().setFromUnitVectors(
    DOWN,
    new THREE.Vector3(...hand).sub(new THREE.Vector3(...elbow)).normalize()
  );

  return (
    <>
      <Limb a={shoulder} joint={elbow} b={hand} radius={0.055} />
      <group position={hand} quaternion={aim}>
        <Hand thumb={-side} />
      </group>
    </>
  );
};

const Leg = ({ side, hip, knee, ankle, toe }: { side: number; hip: V; knee: V; ankle: V; toe: number }) => (
  <>
    <Limb a={hip} joint={knee} b={ankle} radius={0.065} />
    <group position={ankle} rotation={[toe, 0, 0]}>
      <Ball at={[side * 0.02, 0, 0.1]} r={0.13} scale={[0.95, 0.6, 1.7]} />
    </group>
  </>
);

const Face = ({ blink, mood, mouth }: { blink: boolean; mood: number; mouth: number }) => {
  const smile = useMemo(() => {
    const points = Array.from({ length: 21 }, (_, i) => {
      const u = i / 10 - 1;
      const yaw = u * 0.42;
      const pitch = -0.38 + (u * u - 0.5) * mood + 0.085;
      return new THREE.Vector3(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch)
      ).multiplyScalar(HEAD_R + 0.004);
    });
    return new THREE.CatmullRomCurve3(points);
  }, [mood]);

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
      {/* Open mouth while calling out */}
      {mouth > 0.05 && (
        <group rotation={[0.38, 0, 0]}>
          <mesh position={[0, 0, HEAD_R - 0.012]} scale={[1, mouth, 0.3]}>
            <sphereGeometry args={[0.1, 32, 24]} />
            <Gloss color="#050506" />
          </mesh>
        </group>
      )}
      <mesh visible={mouth <= 0.05}>
        <tubeGeometry args={[smile, 40, 0.018, 12]} />
        <Gloss color="#050506" />
      </mesh>
      {[0, 1].map((t) => (
        <mesh key={t} position={smile.getPoint(t)} visible={mouth <= 0.05}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <Gloss color="#050506" />
        </mesh>
      ))}
    </>
  );
};

// ---- Signature accessories ----
const SCARF_COLOR = "#d7192d";

const Cloth = ({ color = SCARF_COLOR }: { color?: string }) => (
  <meshStandardMaterial color={color} roughness={0.7} side={THREE.DoubleSide} />
);

// One flat scarf tail: hangs when standing, streams behind when walking
const Tail = ({ frame, walk, wave, n }: { frame: number; walk: number; wave: number; n: number }) => {
  const SEGMENTS = 20;
  const positions: number[] = [];
  const indices: number[] = [];
  const length = n === 0 ? 0.95 : 0.75;

  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS;
    const flutter = Math.sin(frame * 0.35 - u * 6 + n * 2) * u * (0.03 + walk * 0.09 + wave * 0.02);

    // Hanging position (in front of the body) blended with flying position
    const x = mix(-0.08 - u * (0.14 + n * 0.14) + flutter, -0.05 - n * 0.09, walk);
    const y = mix(0.76 - u * length, 0.76 - u * u * 0.22 + flutter, walk);
    const z = mix(0.13 + Math.sin(u * Math.PI) * 0.06, -0.08 - u * length, walk);
    const half = 0.055 + u * 0.035;

    // Width runs sideways when hanging and up-down when flying
    const wx = half * (1 - walk);
    const wy = half * walk;
    positions.push(x - wx, y - wy, z, x + wx, y + wy, z);

    if (i < SEGMENTS) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return (
    <mesh geometry={geometry}>
      <Cloth color={n === 0 ? SCARF_COLOR : "#b01224"} />
    </mesh>
  );
};

const Scarf = (props: { frame: number; walk: number; wave: number }) => (
  <>
    <mesh position={[0, 0.77, 0]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
      <torusGeometry args={[0.13, 0.07, 16, 40]} />
      <Cloth />
    </mesh>
    <mesh position={[-0.08, 0.74, 0.13 - props.walk * 0.2]}>
      <sphereGeometry args={[0.08, 24, 16]} />
      <Cloth />
    </mesh>
    <Tail {...props} n={0} />
    <Tail {...props} n={1} />
  </>
);

// Magic wand held in the left hand, with a glowing tip
const Wand = ({ hand, frame, wave }: { hand: V; frame: number; wave: number }) => {
  const direction = new THREE.Vector3(-0.45, 0.85, 0.35).normalize();
  const aim = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction
  );
  const glow = 1 + wave * 0.5 + Math.sin(frame * 0.3) * 0.15;

  return (
    <group position={[hand[0], hand[1] - 0.08, hand[2] + 0.06]} quaternion={aim}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.022, 0.04, 0.9, 16]} />
        <meshStandardMaterial color="#8a5a2b" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.79, 0]} scale={glow}>
        <sphereGeometry args={[0.055, 24, 16]} />
        <meshBasicMaterial color="#ffe27a" />
      </mesh>
      <mesh position={[0, 0.79, 0]} scale={glow}>
        <sphereGeometry args={[0.11, 24, 16]} />
        <meshBasicMaterial color="#ffc933" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      {/* Small sparkles circling the tip */}
      {[0, 1, 2, 3].map((i) => {
        const a = frame * 0.12 + (i * Math.PI) / 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 0.19, 0.79 + Math.sin(a * 2) * 0.09, Math.sin(a) * 0.19]}
          >
            <octahedronGeometry args={[0.028]} />
            <meshBasicMaterial color="#fff3b0" />
          </mesh>
        );
      })}
    </group>
  );
};

export const Character = ({
  frame, x, turn, phase, walk, wave, mood, mouth
}: {
  frame: number;
  x: number;
  turn: number;
  phase: number;
  walk: number;
  wave: number;
  mood: number;
  mouth: number;
}) => {
  const { hipY, legs, arms } = getPose(frame, phase, walk, wave);
  const blink = frame % 90 > 84;
  const tilt = wave * (0.08 + Math.sin(frame * 0.2) * 0.05);
  const nod = walk * 0.05 * Math.sin(phase * Math.PI * 4 - 0.8);

  return (
    <group position={[x, 0, 0]}>
      {/* Soft contact shadow */}
      <mesh position={[0, -1.995, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.65, 48]} />
        <meshBasicMaterial color="#000" transparent opacity={0.25} />
      </mesh>

      <group rotation={[0, turn, 0]}>
        {legs.map((leg) => <Leg key={leg.side} {...leg} />)}

        {/* Upper body leans forward when walking, sideways when waving */}
        <group position={[0, hipY, 0]} rotation={[walk * 0.09, 0, wave * 0.04]}>
          <group position={[0, 0.6, 0]}>
            {/* The head turns slightly back toward the camera */}
            <group position={[0, 1.34, 0]} rotation={[nod, -turn * 0.35, tilt]}>
              <mesh>
                <sphereGeometry args={[HEAD_R, 64, 48]} />
                <Gloss color={HEAD_COLOR} />
              </mesh>
              <Face blink={blink} mood={mood} mouth={mouth} />
            </group>

            <Flex
              start={[0, 0.86, 0]}
              bend={[0, 0.1, -0.09]}
              end={[0, -0.6, 0]}
              radius={0.085}
            />

            {arms.map((arm) => <Arm key={arm.side} {...arm} />)}
            <Scarf frame={frame} walk={walk} wave={wave} />
            <Wand hand={arms[0].hand} frame={frame} wave={wave} />
          </group>
        </group>
      </group>
    </group>
  );
};
