import React from "react";

// ---- POSE START ----
export type V = [number, number, number];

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

// ---- 2D cartoon drawing ----
export const UNIT = 163; // screen pixels per world unit
const INK = "#141414";
const R = 0.62 * UNIT; // head radius

export type Look = { hair: string; shirt: string; tie: string; bag: string };

// Change these colours, or pass another "look" to make a new character
export const SAM: Look = { hair: "#8a4b22", shirt: "#2f9e77", tie: "#f6c22d", bag: "#d9552c" };

type P = { x: number; y: number };
const pt = (p: P) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
const half = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
// Control point that makes the curve pass through the knee or elbow
const control = (a: P, j: P, b: P): P => ({ x: 2 * j.x - (a.x + b.x) / 2, y: 2 * j.y - (a.y + b.y) / 2 });

const Line = ({ d, width, color = INK }: { d: string; width: number; color?: string }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);

export const Character = ({
  frame, x, turn, phase, walk, wave, mood, mouth, look = SAM
}: {
  frame: number;
  x: number;
  turn: number;
  phase: number;
  walk: number;
  wave: number;
  mood: number;
  mouth: number;
  look?: Look;
}) => {
  const { hipY, legs, arms } = getPose(frame, phase, walk, wave);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const face = turn < -0.1 ? -1 : 1;
  const originX = 960 + x * UNIT;

  // Turns a 3D pose point into a point on screen
  const at = (v: V, up = 0, shift = 0): P => ({
    x: originX + (v[0] * cos + v[2] * sin + shift) * UNIT,
    y: 540 - (v[1] + up) * UNIT
  });
  const depth = (v: V) => -v[0] * sin + v[2] * cos;

  const up = hipY + 0.6;
  const hip = at([0, hipY, 0]);
  const neck = at([0, 0.82, 0], up);
  const head = at([0, 1.42, 0], up);
  const lean = walk * 5 * face + wave * -2;

  const leg = (l: (typeof legs)[number]) => {
    const a = at(l.hip);
    const b = at(l.ankle);
    const foot = 12 * sin;
    return (
      <g key={l.side}>
        <Line d={`M${pt(a)} Q${pt(control(a, at(l.knee), b))} ${pt(b)}`} width={22} />
        <ellipse
          cx={b.x + foot + l.side * 6 * cos} cy={b.y + 3} rx={30} ry={15} fill={INK}
          transform={`rotate(${l.toe * 40 * face} ${b.x} ${b.y})`}
        />
      </g>
    );
  };

  const arm = (m: (typeof arms)[number]) => {
    const out = m.side * 0.2 * cos;
    const a = at(m.shoulder, up, out);
    const b = at(m.hand, up, out);
    const c = control(a, at(m.elbow, up, out), b);
    const sleeve = `M${pt(a)} Q${pt(half(a, c))} ${pt(half(half(a, c), half(c, b)))}`;
    return (
      <g key={m.side}>
        <Line d={`M${pt(a)} Q${pt(c)} ${pt(b)}`} width={19} />
        <Line d={sleeve} width={46} />
        <Line d={sleeve} width={30} color={look.shirt} />
        <circle cx={b.x} cy={b.y} r={19} fill={INK} />
      </g>
    );
  };

  const isBack = (m: (typeof arms)[number]) => depth(m.hand) < -0.02 && !(m.side === 1 && wave > 0.5);

  // Face
  const sad = Math.max(0, Math.min(1, (0.17 - mood) / 0.29));
  const worried = Math.max(sad, walk * 0.7);
  const blink = frame % 90 > 84;
  const fx = sin * 0.24 * R;
  const tilt = wave * (5 + Math.sin(frame * 0.2) * 3) * -1 + walk * 2 * Math.sin(phase * Math.PI * 4);
  const smile = (mood / 0.17) * 0.14 * R;

  const w = 0.42 * UNIT;
  const torso = `M${neck.x - w * 0.55},${neck.y} Q${neck.x},${neck.y - 14} ${neck.x + w * 0.55},${neck.y}
    L${hip.x + w * 0.66},${hip.y + 6} Q${hip.x},${hip.y + 26} ${hip.x - w * 0.66},${hip.y + 6} Z`;

  return (
    <g>
      <ellipse cx={originX} cy={866} rx={105} ry={17} fill="#000" opacity={0.2} />
      {legs.map(leg)}
      <g transform={`rotate(${lean} ${hip.x} ${hip.y})`}>
        {arms.filter(isBack).map(arm)}

        {/* Backpack */}
        <rect
          x={neck.x - 40 - face * (22 + 44 * walk)} y={neck.y + 16} width={80} height={118} rx={32}
          fill={look.bag} stroke={INK} strokeWidth={9}
        />

        {/* Shirt, collar and tie */}
        <path d={torso} fill={look.shirt} stroke={INK} strokeWidth={9} strokeLinejoin="round" />
        <g transform={`translate(${neck.x + fx * 0.5} ${neck.y})`}>
          <path d="M-9,10 L9,10 L17,86 L0,108 L-17,86 Z" fill={look.tie} stroke={INK} strokeWidth={6} />
          <path d="M0,14 L-32,-2 L-30,30 Z M0,14 L32,-2 L30,30 Z" fill="#fff" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        </g>

        {/* Head */}
        <g transform={`translate(${head.x} ${head.y}) rotate(${tilt})`}>
          <circle r={R} fill="#fff" stroke={INK} strokeWidth={10} />

          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${fx + s * 0.3 * R} ${0.02 * R})`}>
              <ellipse rx={0.095 * R} ry={blink ? 3 : 0.14 * R} fill={INK} />
              {!blink && <circle cx={3} cy={-5} r={4} fill="#fff" />}
              <Line
                d={`M${-0.15 * R},${-0.27 * R - s * worried * 9} Q0,${-0.36 * R - wave * 6} ${0.15 * R},${-0.27 * R + s * worried * 9}`}
                width={9}
              />
            </g>
          ))}

          {mouth > 0.05 ? (
            <g transform={`translate(${fx} ${0.45 * R})`}>
              <ellipse rx={0.17 * R} ry={mouth * 0.24 * R} fill="#5a1216" stroke={INK} strokeWidth={7} />
            </g>
          ) : (
            <Line d={`M${fx - 0.22 * R},${0.44 * R} Q${fx},${0.44 * R + smile * 2} ${fx + 0.22 * R},${0.44 * R}`} width={9} />
          )}

          {/* Swooping hair */}
          <g transform={`scale(${face * R} ${R})`}>
            <path
              d="M-1.04,-0.02 C-1.2,-0.85 -0.62,-1.3 0.05,-1.2 C0.55,-1.52 1.32,-1.18 1.3,-0.72 C1.18,-0.82 1.08,-0.82 0.98,-0.76 C1.12,-0.5 1.08,-0.3 1.02,-0.18 C0.82,-0.52 0.6,-0.62 0.38,-0.58 C0.05,-0.42 -0.45,-0.48 -0.66,-0.62 C-0.82,-0.42 -0.9,-0.2 -0.86,0.04 Z"
              fill={look.hair} stroke={INK} strokeWidth={0.085} strokeLinejoin="round"
            />
            <path d="M-0.55,-0.92 Q0,-1.14 0.5,-1.06" fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={0.09} strokeLinecap="round" />
          </g>

          {/* Sweat drop when rushing or upset */}
          {(walk > 0.5 || sad > 0.5) && (
            <path
              transform={`translate(${-face * 0.86 * R} ${-0.02 * R + ((frame * 2) % 24)})`}
              d="M0,-20 C8,-6 13,2 13,9 A13,13 0 1 1 -13,9 C-13,2 -8,-6 0,-20 Z"
              fill="#7ccdf5" stroke={INK} strokeWidth={5}
            />
          )}
        </g>

        {arms.filter((m) => !isBack(m)).map(arm)}
      </g>
    </g>
  );
};


const House = ({ x, w, h, wall, roof }: { x: number; w: number; h: number; wall: string; roof: string }) => (
  <g stroke={INK} strokeWidth={7} strokeLinejoin="round">
    <rect x={x} y={810 - h} width={w} height={h} fill={wall} />
    <path d={`M${x - 25},${810 - h} L${x + w / 2},${810 - h - 110} L${x + w + 25},${810 - h} Z`} fill={roof} />
    {[0.16, 0.6].map((k) => (
      <rect key={k} x={x + w * k} y={810 - h + 50} width={w * 0.24} height={80} rx={8} fill="#bfe8ff" />
    ))}
    <rect x={x + w * 0.38} y={690} width={w * 0.24} height={120} rx={10} fill="#8a4b22" />
  </g>
);

export const Background = ({ frame }: { frame: number }) => (
  <g>
    <rect width={1920} height={1080} fill="#aee0ff" />
    <circle cx={1700} cy={150} r={70} fill="#ffd84d" stroke={INK} strokeWidth={7} />
    {[220, 850, 1330].map((x, i) => (
      <path
        key={x}
        transform={`translate(${x + frame * 0.25} ${i === 1 ? 110 : 190})`}
        d="M0,60 C-50,60 -50,0 5,5 C10,-55 110,-55 125,-5 C180,-20 205,60 140,60 Z"
        fill="#fff" stroke={INK} strokeWidth={6}
      />
    ))}
    <House x={90} w={300} h={270} wall="#ffd27f" roof="#d9552c" />
    <House x={470} w={260} h={330} wall="#f7a8a0" roof="#7a4fa3" />
    <House x={1130} w={320} h={250} wall="#b9e4a4" roof="#2f7fb5" />
    <House x={1540} w={270} h={310} wall="#ffe39a" roof="#c9444b" />
    <rect x={-10} y={810} width={1940} height={90} fill="#cfd3da" stroke={INK} strokeWidth={7} />
    <rect x={-10} y={900} width={1940} height={190} fill="#676d78" stroke={INK} strokeWidth={7} />
    <path d="M0,975 H1920" stroke="#fff" strokeWidth={14} strokeDasharray="90 70" />
    {/* Bus stop sign */}
    <rect x={1470} y={500} width={18} height={355} fill="#8b93a1" stroke={INK} strokeWidth={6} />
    <rect x={1420} y={430} width={118} height={100} rx={18} fill="#2f7fb5" stroke={INK} strokeWidth={7} />
    <text x={1479} y={496} textAnchor="middle" fontSize={44} fontWeight="bold" fontFamily="sans-serif" fill="#fff">BUS</text>
  </g>
);
