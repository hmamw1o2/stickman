import { FPS, scenes } from "./story";
import { STRIDE } from "./Character";

// All music and effects are generated here, so there are no audio files to add
const RATE = 22050;

const note = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export const makeSoundtrack = (leaveAt: number): string => {
  const total = scenes.reduce((sum, s) => sum + s.seconds, 0);
  const samples = new Float32Array(Math.ceil(total * RATE));

  const add = (start: number, length: number, wave: (t: number) => number) => {
    const first = Math.floor(start * RATE);
    for (let i = 0; i < length * RATE && first + i < samples.length; i++) {
      samples[first + i] += wave(i / RATE);
    }
  };

  // A soft plucked note
  const pluck = (start: number, midi: number, volume: number, length = 0.45) => {
    const f = note(midi);
    add(start, length, (t) =>
      volume * Math.min(1, t * 200) * Math.exp(-t * (3 / length)) * (1 - t / length) *
      (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t))
    );
  };

  const sadStart = scenes[0].seconds + scenes[1].seconds;

  // Cheerful tune while Sam hurries
  const tune = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 74, 79];
  const bass = [48, 50, 48, 55];
  for (let i = 0; i * 0.25 < sadStart; i++) {
    pluck(i * 0.25, tune[i % tune.length], 0.11, 0.35);
    if (i % 4 === 0) pluck(i * 0.25, bass[Math.floor(i / 4) % bass.length], 0.16, 0.8);
  }

  // Slow falling notes once the bus has gone
  [69, 67, 65, 64].forEach((midi, i) => {
    const length = i === 3 ? 1.2 : 0.7;
    pluck(sadStart + 0.1 + i * 0.6, midi, 0.2, length);
    pluck(sadStart + 0.1 + i * 0.6, midi - 24, 0.14, length);
  });

  // Footsteps, timed to the walk cycle
  let seed = 7;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  let sceneStart = 0;
  for (const s of scenes) {
    if (s.action === "walk") {
      const every = (STRIDE / 2) / (Math.abs(s.to - s.from) / s.seconds);
      for (let t = 0.05; t < s.seconds; t += every) {
        let smooth = 0;
        add(sceneStart + t, 0.1, (u) => {
          smooth += (noise() - smooth) * 0.18;
          return Math.exp(-u * 45) * (0.55 * smooth + 0.2 * Math.sin(2 * Math.PI * 90 * u));
        });
      }
    }
    sceneStart += s.seconds;
  }

  // Bus: idling engine, two beeps, then driving away
  const leave = leaveAt / FPS;
  const drive = 1.8;
  let phase = 0;
  let rumble = 0;
  add(0, leave + drive, (t) => {
    const k = Math.max(0, (t - leave) / drive);
    phase += (2 * Math.PI * (48 + 80 * k)) / RATE;
    rumble += (noise() - rumble) * 0.05;
    const volume = t < leave ? 0.035 + (t > scenes[0].seconds ? 0.03 : 0) : 0.2 * (1 - k);
    return volume * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase) + rumble);
  });
  [leave - 0.45, leave - 0.2].forEach((start) => {
    add(start, 0.16, (t) =>
      0.13 * Math.min(1, t * 100, (0.16 - t) * 100) *
      (Math.sin(2 * Math.PI * 370 * t) + Math.sin(2 * Math.PI * 466 * t))
    );
  });

  // Pack the samples into a WAV file, as a data URL
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => {
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
  });

  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 8192)));
  }
  return "data:audio/wav;base64," + btoa(binary);
};
