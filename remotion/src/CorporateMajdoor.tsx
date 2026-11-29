// "Corporate majdoor" reel: Bold style (heavy white caps, black word on a lime bar),
// bold energy (light flash, whips, punch-ins). The footage is pre-cut by
// src/before_after.py (projects/corporate_majdoor_02_base.json) into public/cm/base.mp4.
import React from "react";
import {
  AbsoluteFill,
  Easing,
  OffthreadVideo,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const FONT = "MontserratLocal";
const LIME = "#D4E79E";
const INK = "#0E0F0C";

// --- fonts (local files: no network needed at render time) ---------------------
const fontHandle = delayRender("fonts");
Promise.all(
  [800, 900].map((w) =>
    new FontFace(FONT, `url(${staticFile(`cm/fonts/montserrat-latin-${w}-normal.woff2`)}) format('woff2')`, {
      weight: String(w),
    })
      .load()
      .then((f) => (document.fonts as unknown as Set<FontFace>).add(f)),
  ),
).then(() => continueRender(fontHandle));

// --- timeline (frames @30fps) --------------------------------------------------
// cuts in base.mp4: office | lift | fast walk | slow-mo tempo | peek + freeze
const CUTS = [60, 110, 191, 281];
const FLASH_AT = 60; // weekday -> weekend
const WHIPS = [60, 281];
const PUNCHES = [110, 191, 281];
const DURATION = 371;

type Word = { t: string; accent?: boolean };
type Line = Word[];
type Beat = {
  from: number;
  to: number;
  label?: string;
  lines: Line[];
  size: number;
  align: "left" | "right";
  bottom: number; // px from the bottom of the frame to the block's bottom edge
  lineDelay?: number[]; // frames after `from` per line
};

const BEATS: Beat[] = [
  {
    from: 4, to: 57, label: "MON – FRI", size: 112, align: "left", bottom: 470,
    lines: [[{ t: "CORPORATE" }], [{ t: "MAJDOOR", accent: true }]],
  },
  {
    from: 66, to: 186, label: "SAT – SUN", size: 96, align: "left", bottom: 470,
    lines: [[{ t: "APNE" }], [{ t: "BUSINESS KI" }], [{ t: "MAJDOOR", accent: true }]],
  },
  {
    from: 197, to: 277, size: 96, align: "left", bottom: 470,
    lines: [[{ t: "BOSS BHI MAIN," }], [{ t: "MAJDOOR", accent: true }], [{ t: "BHI MAIN." }]],
    lineDelay: [0, 14, 20],
  },
  {
    from: 287, to: DURATION, size: 88, align: "right", bottom: 470,
    lines: [[{ t: "WEEKEND" }], [{ t: "OFF?" }], [{ t: "KABHI NAHI.", accent: true }]],
    lineDelay: [0, 5, 30],
  },
];

// --- camera: punch-ins, whips, slow push on the freeze ---------------------------
const camera = (f: number) => {
  let scale = 1;
  let x = 0;
  let blur = 0;
  for (const p of PUNCHES) {
    if (f >= p && f < p + 10) {
      scale *= interpolate(f, [p, p + 10], [1.08, 1], { easing: Easing.out(Easing.cubic) });
    }
  }
  for (const w of WHIPS) {
    if (f >= w - 4 && f < w) {
      const p = (f - (w - 4)) / 4;
      x = -p * p * 110;
      blur = p * 18;
      scale *= 1.24;
    } else if (f >= w && f < w + 5) {
      const p = 1 - (f - w) / 5;
      x = p * p * 110;
      blur = p * 18;
      scale *= 1.24;
    }
  }
  // freeze-frame ending: slow push-in
  scale *= interpolate(f, [329, DURATION], [1, 1.05], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return { transform: `translateX(${x}px) scale(${scale})`, filter: blur ? `blur(${blur}px)` : undefined };
};

const Flash: React.FC = () => {
  const f = useCurrentFrame();
  const o = interpolate(f, [FLASH_AT - 2, FLASH_AT, FLASH_AT + 7], [0, 0.92, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return <AbsoluteFill style={{ background: "#FFFDF5", opacity: o }} />;
};

// soft darkening of the lower part so white text reads without outlines
const Shade: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        "linear-gradient(to bottom, rgba(0,0,0,0) 45%, rgba(0,0,0,0.42) 70%, rgba(0,0,0,0.55) 100%)",
    }}
  />
);

const AccentWord: React.FC<{ text: string; local: number; size: number; align: "left" | "right" }> = ({
  text,
  local,
  size,
  align,
}) => {
  // the bar sweeps in over 7 frames, then the word lands on it
  const bar = interpolate(local, [0, 7], [0, 1], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const word = interpolate(local, [3, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <span style={{ position: "relative", display: "inline-block", padding: `0 ${size * 0.16}px` }}>
      <span
        style={{
          position: "absolute",
          inset: `${size * 0.04}px 0 ${size * 0.02}px 0`,
          background: LIME,
          transform: `scaleX(${bar})`,
          transformOrigin: align === "left" ? "left center" : "right center",
        }}
      />
      <span style={{ position: "relative", color: INK, opacity: word }}>{text}</span>
    </span>
  );
};

const BeatText: React.FC<{ beat: Beat }> = ({ beat }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < beat.from || f >= beat.to) return null;
  const exitStart = beat.to - 8;
  const exit = beat.to >= DURATION ? 0 : interpolate(f, [exitStart, beat.to], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const side = beat.align === "left" ? { left: 72 } : { right: 120 };
  const enter = (delay: number) =>
    spring({ frame: f - beat.from - delay, fps, config: { damping: 14, stiffness: 190, mass: 0.7 } });

  const labelIn = enter(0);
  return (
    <div
      style={{
        position: "absolute",
        bottom: beat.bottom,
        ...side,
        display: "flex",
        flexDirection: "column",
        alignItems: beat.align === "left" ? "flex-start" : "flex-end",
        fontFamily: FONT,
        opacity: 1 - exit,
        transform: `translateY(${-exit * 30}px)`,
      }}
    >
      {beat.label ? (
        <div
          style={{
            fontWeight: 800,
            fontSize: 34,
            letterSpacing: "0.2em",
            color: INK,
            background: LIME,
            borderRadius: 999,
            padding: "8px 22px 8px 26px",
            marginBottom: 18,
            opacity: labelIn,
            transform: `translateY(${(1 - labelIn) * 24}px)`,
          }}
        >
          {beat.label}
        </div>
      ) : null}
      {beat.lines.map((line, i) => {
        const delay = beat.lineDelay?.[i] ?? 3 + i * 4;
        const s = enter(delay);
        const local = f - beat.from - delay;
        if (local < 0) return null;
        return (
          <div
            key={i}
            style={{
              fontWeight: 900,
              fontSize: beat.size,
              lineHeight: 1.04,
              color: "white",
              whiteSpace: "nowrap",
              opacity: Math.min(1, s * 1.4),
              transform: `translateY(${(1 - s) * 60}px)`,
              display: "flex",
              gap: beat.size * 0.24,
            }}
          >
            {line.map((w, j) =>
              w.accent ? (
                <AccentWord key={j} text={w.t} local={local} size={beat.size} align={beat.align} />
              ) : (
                <span key={j}>{w.t}</span>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
};

export const CorporateMajdoor: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "black", overflow: "hidden" }}>
      <AbsoluteFill style={camera(f)}>
        <OffthreadVideo src={staticFile("cm/base.mp4")} muted />
      </AbsoluteFill>
      <Shade />
      {BEATS.map((b, i) => (
        <BeatText key={i} beat={b} />
      ))}
      <Flash />
    </AbsoluteFill>
  );
};

export const CORPORATE_MAJDOOR_FRAMES = DURATION;
export const CORPORATE_MAJDOOR_CUTS = CUTS;
