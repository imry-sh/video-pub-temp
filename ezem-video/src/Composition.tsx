import React from "react";
import {
  AbsoluteFill,
  Composition,
  Easing,
  interpolate,
  random,
  Img,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Audio } from "@remotion/media";
import { frank, heebo, mono } from "./fonts";

const W = 1080;
const H = 1920;
const FPS = 30;

// צבעים
const BG = "#090e18";
const INK = "#ece6d6";
const BLUE = "#7fa6d8";
const DIM = "rgba(127,166,216,0.45)";
const ACC = "#e2543c";

// גבולות השוטים (מאץ' קאטים)
const CUT1 = 150;
const CUT2 = 1020;
const TOTAL = 1200;

// ---------- כלי עזר ----------
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);

const p = (f: number, start: number, dur: number, ease = OUT) =>
  interpolate(f, [start, start + dur], [0, 1], { ...clamp, easing: ease });

type Cam = { f: number; x: number; y: number; z: number; r: number; e?: (t: number) => number };

const camAt = (f: number, keys: Cam[]) => {
  if (f <= keys[0].f) return keys[0];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (f <= b.f) {
      const t = (b.e ?? INOUT)((f - a.f) / (b.f - a.f));
      // זום באינטרפולציה לוגריתמית - מרגיש כמו תנועת מצלמה אמיתית
      const z = Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * t);
      return { f, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z, r: a.r + (b.r - a.r) * t };
    }
  }
  return keys[keys.length - 1];
};

// עולם עם מצלמה
const World: React.FC<{ cam: Cam; children: React.ReactNode; frame: number }> = ({ cam, children, frame }) => {
  // רעד מצלמה עדין ("יד")
  const sx = Math.sin(frame / 23) * 3 + Math.sin(frame / 11) * 1.2;
  const sy = Math.cos(frame / 29) * 3 + Math.sin(frame / 13) * 1.2;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        transformOrigin: "0 0",
        transform: `translate(${W / 2 + sx}px, ${H / 2 + sy}px) rotate(${cam.r}deg) scale(${cam.z}) translate(${-cam.x}px, ${-cam.y}px)`,
      }}
    >
      {children}
    </div>
  );
};

// שכבת SVG בקואורדינטות עולם
const Svg: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <svg
    width={8000}
    height={8000}
    viewBox="-4000 -4000 8000 8000"
    style={{ position: "absolute", left: -4000, top: -4000, overflow: "visible", ...style }}
  >
    {children}
  </svg>
);

const Grid: React.FC<{ opacity?: number }> = ({ opacity = 1 }) => (
  <Svg style={{ opacity }}>
    <defs>
      <pattern id="minor" width={40} height={40} patternUnits="userSpaceOnUse" x={0} y={0}>
        <path d="M40 0 L0 0 0 40" fill="none" stroke="rgba(127,166,216,0.07)" strokeWidth={1} />
      </pattern>
      <pattern id="major" width={200} height={200} patternUnits="userSpaceOnUse" x={0} y={0}>
        <rect width={200} height={200} fill="url(#minor)" />
        <path d="M200 0 L0 0 0 200" fill="none" stroke="rgba(127,166,216,0.14)" strokeWidth={1.2} />
      </pattern>
    </defs>
    <rect x={-4000} y={-4000} width={8000} height={8000} fill="url(#major)" />
  </Svg>
);

// טקסט בעולם
const T: React.FC<{
  x: number;
  y: number;
  size: number;
  font?: string;
  weight?: number;
  color?: string;
  style?: React.CSSProperties;
  anchor?: "center" | "right" | "left";
  children: React.ReactNode;
}> = ({ x, y, size, font = heebo, weight = 400, color = INK, style, anchor = "center", children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      fontFamily: font,
      fontWeight: weight,
      fontSize: size,
      color,
      direction: "rtl",
      whiteSpace: "nowrap",
      lineHeight: 1,
      translate: anchor === "center" ? "-50% -50%" : anchor === "right" ? "-100% -50%" : "0 -50%",
      ...style,
    }}
  >
    {children}
  </div>
);

// אנימציית מילה קינטית: נכנסת עם טשטוש, מרווח אותיות והחלקה
const kin = (f: number, start: number, dur = 18, dist = 40): React.CSSProperties => {
  const t = p(f, start, dur);
  return {
    opacity: t,
    filter: `blur(${(1 - t) * 14}px)`,
    letterSpacing: `${(1 - t) * 0.35}em`,
    marginTop: (1 - t) * dist,
  };
};

const Words: React.FC<{ text: string; f: number; start: number; gap?: number; stagger?: number }> = ({
  text,
  f,
  start,
  gap = 0.28,
  stagger = 5,
}) => (
  <span style={{ display: "inline-flex", gap: `${gap}em`, direction: "rtl" }}>
    {text.split(" ").map((w, i) => (
      <span key={i} style={{ display: "inline-block", position: "relative", ...kin(f, start + i * stagger) }}>
        {w}
      </span>
    ))}
  </span>
);

// ---------- גאומטריה ----------
const R_OUT = 440;
const R_MID = 270;
const R_CORE = 16;

const pt = (r: number, deg: number) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const arc = (r: number, a0: number, a1: number) => {
  const [x0, y0] = pt(r, a0);
  const [x1, y1] = pt(r, a1);
  return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
const wobble = (r: number, amp: number, ph: number) => {
  const pts: string[] = [];
  for (let i = 0; i <= 360; i += 2) {
    const a = (i * Math.PI) / 180;
    const rr = r + amp * (0.6 * Math.sin(7 * a + ph) + 0.4 * Math.sin(13 * a - ph * 1.7));
    pts.push(`${(rr * Math.cos(a)).toFixed(2)} ${(rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts;
};

const draw = (t: number): React.SVGProps<SVGPathElement> => ({
  pathLength: 1,
  strokeDasharray: "1 1",
  strokeDashoffset: 1 - t,
});

// ---------- שוט 1: טיפוגרפיה קינטית ----------
const Shot1: React.FC<{ f: number }> = ({ f }) => {
  const cam = camAt(f, [
    { f: 0, x: 0, y: -40, z: 0.94, r: 1.2 },
    { f: CUT1, x: 0, y: 0, z: 1.0, r: 0, e: Easing.bezier(0.4, 0, 0.6, 1) },
  ]);
  const collapse = p(f, 106, 20, Easing.bezier(0.7, 0, 0.84, 0));
  const lineT = p(f, 118, 28, Easing.bezier(0.3, 0, 0.1, 1));
  const rows = [
    { w: "לבושים", i: "03", y: -250, s: 86 },
    { w: "מדות", i: "02", y: 0, s: 74 },
    { w: "עצם", i: "01", y: 250, s: 62 },
  ];
  return (
    <World cam={cam} frame={f}>
      <Grid opacity={p(f, 0, 30)} />
      <T x={0} y={-760} size={32} color={BLUE} style={{ ...kin(f, 4, 20, 0) }}>
        הערה יא · חתך א–א
      </T>
      <T x={0} y={-560} size={92} weight={300} style={{ opacity: 1 - p(f, 100, 14) }}>
        <Words text="לכל אדם יש" f={f} start={10} stagger={7} />
      </T>
      {rows.map((r) => {
        const t = p(f, r.s, 22);
        return (
          <div
            key={r.w}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              translate: `0px ${r.y * (1 - collapse)}px`,
              scale: `1 ${1 - collapse * 0.98}`,
              opacity: 1 - p(f, 122, 6),
            }}
          >
            <T x={0} y={0} size={210} weight={900} style={{ scale: interpolate(t, [0, 1], [1.35, 1]), ...kin(f, r.s, 22, 0) }}>
              {r.w}
            </T>
            <T x={-470} y={-80} size={30} font={mono} color={ACC} anchor="left" style={{ direction: "ltr", opacity: p(f, r.s + 8, 10) }}>
              {r.i}
            </T>
            <svg style={{ position: "absolute", left: -470, top: 110, overflow: "visible" }} width={940} height={4}>
              <path d="M940 1 L0 1" stroke={DIM} strokeWidth={2} fill="none" {...draw(p(f, r.s + 6, 26))} />
            </svg>
          </div>
        );
      })}
      {/* קו מרכז - יעבור במאץ' קאט לציר החתך */}
      <Svg>
        <path
          d="M620 0 L-620 0"
          stroke={BLUE}
          strokeWidth={2.4}
          strokeDasharray="60 14 8 14"
          fill="none"
          style={{ clipPath: `inset(0 0 0 ${(1 - lineT) * 100}%)` }}
        />
      </Svg>
    </World>
  );
};

// ---------- שוט 2: השרטוט הטכני והמצלמה הרציפה ----------
const CAM2: Cam[] = [
  { f: CUT1, x: 0, y: 0, z: 0.95, r: 0 },
  { f: 270, x: 0, y: -40, z: 0.88, r: 0 },
  { f: 330, x: 0, y: -50, z: 0.9, r: 0, e: Easing.linear },
  { f: 380, x: 0, y: 690, z: 1.85, r: -4 },
  { f: 560, x: 0, y: 715, z: 1.97, r: -6, e: Easing.linear },
  { f: 615, x: -560, y: 0, z: 1.85, r: -90 },
  { f: 780, x: -575, y: 8, z: 1.96, r: -93, e: Easing.linear },
  { f: 835, x: 0, y: 0, z: 4.4, r: -180 },
  { f: 985, x: 0, y: 0, z: 4.75, r: -186, e: Easing.linear },
  { f: CUT2, x: 0, y: 0, z: 160 * (13 / 16), r: -200, e: Easing.bezier(0.7, 0, 0.95, 0.4) },
];

const Leader: React.FC<{ d: string; t: number }> = ({ d, t }) => (
  <path d={d} stroke={BLUE} strokeWidth={1.6} fill="none" {...draw(t)} />
);

const Shot2: React.FC<{ f: number }> = ({ f }) => {
  const cam = camAt(f, CAM2);

  // שלבי הבנייה
  const vAxis = p(f, 150, 40);
  const outT = [0, 1, 2].map((i) => p(f, 160 + i * 12, 40, INOUT));
  const midT = p(f, 175, 45, INOUT);
  const coreT = p(f, 205, 18);
  const labT = p(f, 220, 30);

  // תחנה B: החלפת הלבושים
  const erase = p(f, 410, 26, INOUT);
  const redraw = [0, 1, 2].map((i) => p(f, 436 + i * 8, 34, INOUT));

  // תחנה C: עידון המדות
  const amp = interpolate(f, [150, 735, 778], [16, 16, 0], { ...clamp, easing: INOUT });
  const ph = f / 40;

  // תחנה D: הכל מסתובב, העצם קבוע
  const spin = interpolate(f, [800, CUT2], [0, 70], { ...clamp, easing: Easing.bezier(0.5, 0, 0.9, 1) });

  // מיקוד
  const focusB = p(f, 360, 30) * (1 - p(f, 570, 30));
  const focusC = p(f, 580, 30) * (1 - p(f, 790, 30));
  const focusD = p(f, 790, 30);
  const outOp = 1 - 0.85 * focusC - 0.55 * focusD;
  const midOp = 1 - 0.6 * focusB - 0.55 * focusD;
  const overviewOp = 1 - p(f, 330, 30);

  const midOuter = wobble(R_MID + 16, amp, ph);
  const midInner = wobble(R_MID - 16, amp * 0.8, ph + 0.6);
  const bandPath = `M${midOuter.join(" L")} Z M${[...midInner].reverse().join(" L")} Z`;

  const ARCS = [
    { c: -90, name: "מחשבה" },
    { c: 30, name: "דיבור" },
    { c: 150, name: "מעשה" },
  ];

  return (
    <World cam={cam} frame={f}>
      <Grid />
      <Svg>
        <defs>
          <pattern id="hatch" width={12} height={12} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={12} stroke={BLUE} strokeWidth={1.4} opacity={0.55} />
          </pattern>
          <radialGradient id="coreGlow">
            <stop offset="0" stopColor={ACC} stopOpacity={0.55} />
            <stop offset="1" stopColor={ACC} stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* צירים */}
        <path d="M620 0 L-620 0" stroke={BLUE} strokeWidth={2.4} strokeDasharray="60 14 8 14" fill="none" opacity={1 - 0.6 * p(f, 240, 40)} />
        <path
          d="M0 -620 L0 620"
          stroke={BLUE}
          strokeWidth={2.4}
          strokeDasharray="60 14 8 14"
          fill="none"
          opacity={1 - 0.6 * p(f, 240, 40)}
          style={{ clipPath: `inset(${(1 - vAxis) * 50}% 0 ${(1 - vAxis) * 50}% 0)` }}
        />

        {/* לבושים: שלוש קשתות */}
        <g transform={`rotate(${spin})`} opacity={outOp}>
          <circle r={R_OUT + 34} fill="none" stroke={DIM} strokeWidth={1} strokeDasharray="4 10" opacity={labT} />
          {ARCS.map((a, i) => (
            <path
              key={a.name}
              d={arc(R_OUT, a.c - 55, a.c + 55)}
              stroke={INK}
              strokeWidth={22}
              fill="none"
              {...draw(outT[i] * (1 - erase))}
            />
          ))}
          {/* הלבושים החדשים */}
          {ARCS.map((a, i) => (
            <path
              key={"n" + a.name}
              d={arc(R_OUT, a.c - 85, a.c - 5)}
              stroke={ACC}
              strokeWidth={22}
              fill="none"
              {...draw(redraw[i])}
            />
          ))}
        </g>

        {/* מדות: טבעת מקווקוות */}
        <g transform={`rotate(${-spin * 0.6})`} opacity={midOp}>
          <path d={bandPath} fill="url(#hatch)" fillRule="evenodd" opacity={p(f, 200, 30)} />
          <path d={`M${midOuter.join(" L")} Z`} stroke={INK} strokeWidth={3} fill="none" {...draw(midT)} />
          <path d={`M${midInner.join(" L")} Z`} stroke={INK} strokeWidth={3} fill="none" {...draw(midT)} />
        </g>

        {/* עצם */}
        <circle r={110 * coreT} fill="url(#coreGlow)" opacity={0.5 + 0.5 * focusD} />
        <circle r={34} fill="none" stroke={ACC} strokeWidth={1.2} strokeDasharray="3 5" opacity={coreT} />
        <path d="M-70 0 L-26 0 M26 0 L70 0 M0 -70 L0 -26 M0 26 L0 70" stroke={ACC} strokeWidth={1.4} opacity={coreT} />

        {/* קווי מידה וקריאות - מבט על */}
        <g opacity={overviewOp}>
          <Leader d="M311 -311 L380 -410 L540 -410" t={p(f, 220, 30)} />
          <Leader d="M-234 -135 L-380 -470 L-545 -470" t={p(f, 258, 30)} />
          <Leader d="M-12 12 L-200 640 L-330 640" t={p(f, 306, 26)} />
          <g opacity={p(f, 215, 30)}>
            <path d="M-440 20 L-440 560 M440 20 L440 560" stroke={DIM} strokeWidth={1} />
            <path d="M-440 530 L440 530" stroke={BLUE} strokeWidth={1.4} {...draw(p(f, 215, 40))} />
            <path d="M-440 530 l22 -7 l0 14 Z M440 530 l-22 -7 l0 14 Z" fill={BLUE} />
          </g>
        </g>
      </Svg>

      <div style={{ position: "absolute", left: -R_CORE * coreT, top: -R_CORE * coreT, width: 2 * R_CORE * coreT, height: 2 * R_CORE * coreT, borderRadius: "50%", background: ACC }} />

      {/* תוויות מבט-על */}
      <div style={{ opacity: overviewOp }}>
        <T x={0} y={-790} size={30} color={BLUE} style={{ ...kin(f, 160, 20, 0) }}>
          חתך א–א · מבנה האדם
        </T>
        <T x={0} y={-700} size={76} weight={900}>
          <Words text="עצם · מדות · לבושים" f={f} start={170} stagger={6} />
        </T>
        <T x={540} y={-445} size={46} weight={700} anchor="right" style={kin(f, 225, 18, 0)}>
          לבושים
        </T>
        <T x={-545} y={-505} size={46} weight={700} anchor="left" style={kin(f, 265, 18, 0)}>
          מדות
        </T>
        <T x={-330} y={605} size={46} weight={700} anchor="left" style={{ ...kin(f, 312, 18, 0), color: ACC }}>
          עצם
        </T>
        <T x={0} y={565} size={26} font={mono} color={BLUE} style={{ direction: "ltr", opacity: p(f, 230, 20) }}>
          Ø 880
        </T>
      </div>

      {/* שמות הלבושים על הקשתות */}
      <div style={{ rotate: `${spin}deg`, position: "absolute", left: 0, top: 0, opacity: outOp }}>
        {ARCS.map((a, i) => {
          const [x, y] = pt(R_OUT + 72, a.c);
          return (
            <T key={a.name} x={x} y={y} size={34} weight={400} color={INK} style={{ rotate: `${4 - spin}deg`, opacity: p(f, 250 + i * 6, 20) * (1 - erase * 0.5) }}>
              {a.name}
            </T>
          );
        })}
      </div>

      {/* ---------- תחנה B: לבושים ---------- */}
      <div style={{ position: "absolute", left: 0, top: 820, rotate: "5deg", opacity: 1 - p(f, 565, 20) }}>
        <T x={0} y={-180} size={22} color={BLUE} style={{ ...kin(f, 372, 18, 0) }}>
          חיצוני · 03
        </T>
        <T x={0} y={-110} size={82} weight={900} style={kin(f, 378, 22)}>
          לבושים
        </T>
        <T x={0} y={-35} size={28} weight={300} color={INK}>
          <Words text="לפי כל השיטות — אפשר לשנות לגמרי" f={f} start={392} stagger={4} />
        </T>
        <T x={0} y={50} size={40} font={frank} weight={700} color={ACC}>
          <Words text="״אני אחר" f={f} start={462} stagger={8} />
        </T>
        <T x={0} y={105} size={40} font={frank} weight={700} color={INK}>
          <Words text="ואיני אותו האיש" f={f} start={480} stagger={7} />
        </T>
        <T x={0} y={160} size={40} font={frank} weight={700} color={INK}>
          <Words text="שעשה אותן המעשים״" f={f} start={500} stagger={7} />
        </T>
        <T x={0} y={215} size={18} weight={400} color={BLUE} style={kin(f, 520, 18, 0)}>
          רמב״ם, הלכות תשובה פ״ב ה״ד
        </T>
      </div>

      {/* ---------- תחנה C: מדות ---------- */}
      <div style={{ position: "absolute", left: -760, top: 0, rotate: "90deg", opacity: p(f, 590, 20) * (1 - p(f, 790, 20)) }}>
        <T x={0} y={-190} size={22} color={BLUE} style={{ ...kin(f, 612, 18, 0) }}>
          אמצעי · 02
        </T>
        <T x={0} y={-120} size={82} weight={900} style={kin(f, 618, 22)}>
          מדות
        </T>
        <T x={0} y={-45} size={28} weight={300}>
          <Words text="על ידי עבודת חב״ד" f={f} start={632} stagger={5} />
        </T>
        <T x={0} y={0} size={28} weight={300}>
          <Words text="אפשר לשנות גם את המדות" f={f} start={650} stagger={5} />
        </T>
        <div style={{ position: "absolute", left: 0, top: 80, opacity: p(f, 690, 16) }}>
          <T x={0} y={0} size={44} weight={700} color={DIM}>
            שינוי ממשי
          </T>
          <svg style={{ position: "absolute", left: -125, top: -2, overflow: "visible" }} width={250} height={4}>
            <path d="M250 2 L0 2" stroke={ACC} strokeWidth={5} {...draw(p(f, 712, 18, INOUT))} />
          </svg>
        </div>
        <T x={0} y={150} size={64} font={frank} weight={700} color={ACC} style={kin(f, 732, 22)}>
          אלא עידון
        </T>
        <T x={0} y={205} size={20} color={BLUE} style={{ opacity: p(f, 745, 16) }}>
          אותה מדה · מזוככת
        </T>
      </div>

      {/* ---------- תחנה D: עצם ---------- */}
      <div style={{ position: "absolute", left: 0, top: 0, rotate: "183deg", opacity: p(f, 815, 20) * (1 - p(f, 990, 14)) }}>
        <T x={0} y={-118} size={10} color={BLUE} style={{ ...kin(f, 830, 16, 0) }}>
          פנימי · 01
        </T>
        <T x={0} y={-92} size={30} weight={900} color={ACC} style={kin(f, 836, 20)}>
          עצם
        </T>
        <T x={0} y={62} size={15} font={frank} weight={700}>
          <Words text="״כל עצם בלתי משתנה״" f={f} start={858} stagger={6} />
        </T>
        <T x={0} y={80} size={9} color={BLUE} style={kin(f, 884, 16, 0)}>
          דרך חיים, שער התשובה
        </T>
        <T x={0} y={104} size={11} weight={300}>
          <Words text="העצמיות כלל לא נודעת" f={f} start={905} stagger={5} />
        </T>
        <T x={0} y={122} size={9} font={mono} color={ACC} style={{ ...kin(f, 935, 16, 0) }}>
          ? · רדל״א
        </T>
      </div>
    </World>
  );
};

// ---------- שוט 3: חשיפה ----------
const DOT = { x: -262, y: 128, r: 13 };

const Shot3: React.FC<{ f: number }> = ({ f }) => {
  const cam = camAt(f, [
    { f: CUT2, x: DOT.x, y: DOT.y, z: 160, r: -12 },
    { f: 1056, x: -20, y: 10, z: 1.05, r: 0, e: Easing.bezier(0.45, 0, 0.15, 1) },
    { f: TOTAL, x: -20, y: 20, z: 0.96, r: 0.6, e: Easing.linear },
  ]);
  return (
    <World cam={cam} frame={f}>
      <Grid opacity={p(f, CUT2 + 20, 40)} />
      <T x={-10} y={-460} size={30} color={BLUE} style={{ ...kin(f, 1048, 18, 0) }}>
        התוצאה · שינוי פנימי
      </T>
      <T x={-10} y={-80} size={190} font={frank} weight={700} style={{ ...kin(f, 1108, 16) }}>
        מי אני
      </T>
      <T x={DOT.x + 32} y={110} size={190} font={frank} weight={700} anchor="left" style={{ ...kin(f, 1120, 16) }}>
        ומה אני
      </T>
      <Svg>
        <path d="M-470 290 L450 290" stroke={DIM} strokeWidth={2} {...draw(p(f, 1052, 30, INOUT))} />
      </Svg>
      <div style={{ position: "absolute", left: DOT.x - DOT.r, top: DOT.y - DOT.r, width: 2 * DOT.r, height: 2 * DOT.r, borderRadius: "50%", background: ACC }} />
      <T x={-10} y={360} size={44} weight={300}>
        <Words text="עידון המדות — שינוי פנימי" f={f} start={1060} stagger={4} />
      </T>
      <T x={-10} y={430} size={44} weight={700}>
        <Words text="מקבלים ׳חוש׳ באותו עצם" f={f} start={1084} stagger={4} />
      </T>
    </World>
  );
};

// ---------- הוק: פריים פתיחה (מלא כבר מהפריים הראשון - משמש גם כתמונת שער) ----------
const HOOK_LEN = 48;
const Hook: React.FC<{ f: number }> = ({ f }) => {
  const cam = camAt(f, [
    { f: 0, x: 0, y: 0, z: 1.0, r: 0 },
    { f: HOOK_LEN, x: 0, y: 30, z: 1.03, r: -0.6, e: Easing.bezier(0.3, 0, 0.7, 1) },
  ]);
  const pulse = 1 + 0.04 * Math.sin(f / 3.2);
  return (
    <World cam={cam} frame={f}>
      <Grid />
      <Svg>
        <circle cx={0} cy={130} r={250} fill="url(#hookGlow)" />
        <defs>
          <radialGradient id="hookGlow">
            <stop offset="0" stopColor={ACC} stopOpacity={0.55} />
            <stop offset="1" stopColor={ACC} stopOpacity={0} />
          </radialGradient>
        </defs>
        <g transform={`translate(0 130) rotate(${f * 2.2})`}>
          <circle r={215} fill="none" stroke={ACC} strokeWidth={3} strokeDasharray="10 16" />
          <circle r={300} fill="none" stroke={DIM} strokeWidth={1.6} strokeDasharray="4 12" />
        </g>
        <path d="M-520 130 L-240 130 M240 130 L520 130 M0 -150 L0 -110 M0 370 L0 410" stroke={ACC} strokeWidth={2.4} />
        <path d="M600 -230 L-600 -230" stroke={BLUE} strokeWidth={2.4} strokeDasharray="60 14 8 14" />
      </Svg>
      <div
        style={{
          position: "absolute",
          left: -130,
          top: 0,
          width: 260,
          height: 260,
          borderRadius: "50%",
          background: ACC,
          scale: pulse,
          boxShadow: "0 0 80px rgba(226,84,60,0.6)",
        }}
      />
      <T x={0} y={-640} size={168} weight={900}>
        מה בך
      </T>
      <T x={0} y={-440} size={150} weight={900}>
        יכול להשתנות?
      </T>
      <T x={0} y={530} size={104} font={frank} weight={700}>
        ומה —
      </T>
      <T x={0} y={665} size={128} font={frank} weight={700} color={ACC}>
        לעולם לא.
      </T>
    </World>
  );
};

// ---------- פלח סיום: מקור ולוגואים ----------
const END_LEN = 240;
const EndCard: React.FC<{ f: number }> = ({ f }) => {
  const cam = camAt(f, [
    { f: 0, x: 0, y: 30, z: 0.93, r: -0.6 },
    { f: END_LEN, x: 0, y: 0, z: 0.99, r: 0, e: Easing.bezier(0.2, 0, 0.3, 1) },
  ]);
  const frameT = p(f, 0, 40, INOUT);
  return (
    <World cam={cam} frame={f}>
      <Grid opacity={p(f, 0, 20)} />
      {/* מסגרת בסגנון "טבלת כותרת" של שרטוט טכני */}
      <Svg>
        <rect x={-450} y={-730} width={900} height={1460} fill="none" stroke={BLUE} strokeWidth={2.4} {...(draw(frameT) as object)} />
        <rect x={-434} y={-714} width={868} height={1428} fill="none" stroke={DIM} strokeWidth={1} opacity={p(f, 20, 20)} />
        <path d="M450 -330 L-450 -330" stroke={BLUE} strokeWidth={1.6} {...draw(p(f, 18, 30, INOUT))} />
        <path d="M450 330 L-450 330" stroke={BLUE} strokeWidth={1.6} {...draw(p(f, 24, 30, INOUT))} />
        <path d="M-300 205 L300 205" stroke={DIM} strokeWidth={1.4} {...draw(p(f, 70, 26, INOUT))} />
      </Svg>
      {/* נפלאות */}
      <T x={0} y={-668} size={32} color={BLUE} style={kin(f, 22, 18, 0)}>
        מתוך
      </T>
      <Img
        src={staticFile("logos/niflaot.png")}
        style={{
          position: "absolute",
          left: -360,
          top: -610,
          width: 720,
          opacity: p(f, 26, 24),
          filter: `blur(${(1 - p(f, 26, 24)) * 12}px)`,
          scale: interpolate(p(f, 26, 30), [0, 1], [1.12, 1]),
        }}
      />
      {/* המקור */}
      <T x={0} y={-262} size={52} weight={300} style={kin(f, 44, 18, 0)}>
        על פי שיעור
      </T>
      <T x={0} y={-150} size={116} font={frank} weight={700} style={kin(f, 50, 22)}>
        ״ענינה של
      </T>
      <T x={0} y={-25} size={116} font={frank} weight={700} style={kin(f, 58, 22)}>
        תורת החסידות״
      </T>
      <T x={0} y={110} size={54} weight={700} color={ACC} style={kin(f, 70, 18, 0)}>
        נפלאות וישלח תשפ״ז · הערה יא
      </T>
      <T x={0} y={265} size={58} weight={700} style={kin(f, 82, 20, 0)}>
        הרב יצחק גינזבורג שליט״א
      </T>
      {/* גל עיני על לוח בהיר */}
      <div
        style={{
          position: "absolute",
          left: -330,
          top: 395,
          width: 660,
          height: 270,
          borderRadius: 18,
          background: "#F1E6CC",
          boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity: p(f, 96, 22),
          translate: `0px ${(1 - p(f, 96, 26)) * 40}px`,
        }}
      >
        <Img src={staticFile("logos/gal-einai.png")} style={{ width: 590 }} />
      </div>
    </World>
  );
};

// ---------- גימור קולנועי ----------
const Finish: React.FC<{ f: number; real: number; hook?: boolean }> = ({ f, real, hook }) => {
  // כניסה, מעבר לשחור בין הסרטון לפלח הסיום, ויציאה
  const fade = hook
    ? 0
    : real < MAIN_TOTAL
      ? interpolate(real, [MAIN_TOTAL - 24, MAIN_TOTAL], [0, 1], clamp)
      : interpolate(real, [MAIN_TOTAL, MAIN_TOTAL + 14, OUT_TOTAL - 24, OUT_TOTAL], [1, 0, 0, 1], clamp);
  // הבזק קצר בכל קאט
  const flash = Math.max(
    hook ? 0 : interpolate(real, [SKIP, SKIP + 7], [0.22, 0], clamp),
    interpolate(f, [CUT1 - 1, CUT1, CUT1 + 6], [0, 0.18, 0], clamp),
    interpolate(f, [CUT2 - 1, CUT2, CUT2 + 8], [0, 0.12, 0], clamp),
  );
  const leakX = 50 + Math.sin(f / 60) * 30;
  const leakY = 30 + Math.cos(f / 75) * 20;
  return (
    <>
      {/* דליפת אור חמה */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${leakX}% ${leakY}%, rgba(255,140,80,0.10), rgba(0,0,0,0) 55%)`,
          mixBlendMode: "screen",
        }}
      />
      {/* וינייטה */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,0.75) 100%)" }} />
      {/* גרעין פילם */}
      <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.22 }}>
        <svg width={W} height={H}>
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={Math.floor(random(real) * 1000)} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width={W} height={H} filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
      {/* פסי קולנוע עדינים */}
      <AbsoluteFill style={{ borderTop: `70px solid ${BG}`, borderBottom: `70px solid ${BG}`, opacity: 0.85 }} />
      <AbsoluteFill style={{ backgroundColor: "white", opacity: flash }} />
      <AbsoluteFill style={{ backgroundColor: "black", opacity: fade }} />
    </>
  );
};

// מיפוי זמן: מאריך את התחנות כדי לפנות מקום לקריינות (חדש → ציר המקור)
// תזמון לפי ההקלטה של אמרי (פריים בסרטון = (שנייה בקריינות + 1) × 30)
const REMAP: [number, number][] = [
  [0, 0],
  [30, 10], // "לכל אדם יש"
  [80, 62], // "עצם"
  [104, 74], // "מדות"
  [120, 86], // "ולבושים"
  [160, CUT1], // מאץ' קאט 1
  [288, 225], // "בחוץ – הלבושים"
  [366, 265], // "באמצע – המדות"
  [498, 315], // "העצם"
  [528, 330],
  [580, 380], // נסיעה ללבושים
  [754, 396], // "אותם אפשר להחליף לגמרי"
  [891, 462], // "אני אחר"
  [931, 480], // "ואינני"
  [966, 500],
  [1009, 520],
  [1020, 560],
  [1065, 615], // נסיעה למדות
  [1204, 632], // "בעבודה פנימית"
  [1284, 650], // "אפשר לשנות גם אותן"
  [1368, 690], // "לא שינוי"
  [1392, 712],
  [1431, 732], // "זה עידון"
  [1567, 778], // "רק מזוככת"
  [1610, 835], // נסיעה לעצם
  [1739, 858], // "כל עצם בלתי משתנה"
  [1790, 884],
  [1844, 905], // "נסתר"
  [1880, 935],
  [1915, 985],
  [1962, CUT2], // מאץ' קאט 2 – "אז מה כן משתנה?"
  [2038, 1060], // "כשמעדנים את המדות"
  [2100, 1084], // "לחוש את העצם"
  [2234, 1108], // "מי אני"
  [2265, 1120], // "ומה אני"
  [2400, TOTAL],
];
const MAIN_TOTAL = REMAP[REMAP.length - 1][0];
const OUT_TOTAL = MAIN_TOTAL + END_LEN;
// מדלגים על ההתחלה הריקה של הסרטון הראשי אחרי ההוק
const SKIP = 22;
const FULL_TOTAL = HOOK_LEN + OUT_TOTAL - SKIP;
const remap = (f: number) =>
  interpolate(
    f,
    REMAP.map((r) => r[0]),
    REMAP.map((r) => r[1]),
    clamp,
  );

// קריינות: כשתהיה הקלטה, לשים ב-public/audio/narration.mp3 ולהפוך ל-true
const HAS_NARRATION = true;
const VO_START = 30;
const VO_END = VO_START + Math.round(75.5 * 30);

const HookScene: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: BG, overflow: "hidden" }}>
      <Hook f={f} />
      <Finish f={f} real={f} hook />
    </AbsoluteFill>
  );
};

export const MyComponent: React.FC = () => {
  const musicVol = (g: number) => {
    const t = g - HOOK_LEN + SKIP;
    return (
      interpolate(g, [0, 6, FULL_TOTAL - 75, FULL_TOTAL], [0.5, 1, 1, 0], clamp) *
      (HAS_NARRATION
        ? interpolate(t, [-HOOK_LEN, 0, VO_START, VO_START + 15, VO_END, VO_END + 30], [0.9, 0.7, 0.7, 0.26, 0.26, 0.7], clamp)
        : 0.75)
    );
  };
  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <Sequence durationInFrames={HOOK_LEN}>
        <HookScene />
      </Sequence>
      <Sequence from={HOOK_LEN}>
        <Main />
      </Sequence>
      <Audio src={staticFile("audio/nigun-734-piano.mp3")} volume={musicVol} />
    </AbsoluteFill>
  );
};

const Main: React.FC = () => {
  const real = useCurrentFrame() + SKIP;
  const f = remap(real);
  return (
    <AbsoluteFill style={{ backgroundColor: BG, overflow: "hidden" }}>
      {real >= MAIN_TOTAL ? (
        <EndCard f={real - MAIN_TOTAL} />
      ) : f < CUT1 ? (
        <Shot1 f={f} />
      ) : f < CUT2 ? (
        <Shot2 f={f} />
      ) : (
        <Shot3 f={f} />
      )}
      <Finish f={f} real={real} />
      {HAS_NARRATION ? (
        <Sequence from={VO_START - SKIP}>
          <Audio src={staticFile("audio/narration.mp3")} volume={1} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

export const MyComposition = () => {
  return (
    <Composition
      id="EtzemMidotLevushim"
      component={MyComponent}
      durationInFrames={FULL_TOTAL}
      fps={FPS}
      width={W}
      height={H}
    />
  );
};
