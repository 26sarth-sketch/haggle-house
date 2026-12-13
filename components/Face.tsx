// CHARACTER FACES: painted portraits (made with Gemini) for every character, with a
// small SVG cartoon as a fallback. Mood shows as a badge, and anger shakes the portrait.
// Their expression changes with their mood: happy, neutral, annoyed, angry or thinking.
export type Mood = "happy" | "neutral" | "annoyed" | "angry" | "thinking" | "smug";

interface Look {
  skin: string;
  hair: string;
  hairStyle: "bald" | "short" | "long" | "bun" | "bob" | "spiky" | "slick" | "curly";
  shirt: string;
  hat?: "cowboy" | "top" | "sunhat" | "grad" | "tiara" | "bowler";
  glasses?: "round" | "sun" | "half";
  beard?: boolean;
  mustache?: "thin" | "big" | "curly";
  lipstick?: boolean;
  earrings?: boolean;
  pearls?: boolean;
  goldTooth?: boolean;
  bowtie?: string;
}

const LOOKS: Record<string, Look> = {
  rose: { skin: "#f3cfb3", hair: "#d9d9d9", hairStyle: "bun", shirt: "#f29bb8", glasses: "round", pearls: true },
  ellis: { skin: "#e6b48c", hair: "#bdbdbd", hairStyle: "short", shirt: "#8a6a4a", glasses: "half", mustache: "thin", bowtie: "#7a1f2b" },
  dave: { skin: "#d39a6c", hair: "#5a3a22", hairStyle: "bald", shirt: "#262626", beard: true },
  priya: { skin: "#b97a52", hair: "#1d1410", hairStyle: "long", shirt: "#2a9d8f", hat: "grad" },
  hank: { skin: "#e8b48a", hair: "#7a4a24", hairStyle: "short", shirt: "#c0392b", hat: "cowboy", mustache: "big" },
  mei: { skin: "#f2d2ac", hair: "#141414", hairStyle: "bob", shirt: "#7b4fa0", glasses: "round", earrings: true },
  tiffany: { skin: "#f6d5b8", hair: "#f5cf5b", hairStyle: "long", shirt: "#ff4fa3", glasses: "sun", lipstick: true, earrings: true },
  kyle: { skin: "#f0c49c", hair: "#6b4226", hairStyle: "spiky", shirt: "#7f8c8d" },
  vinnie: { skin: "#d9a27a", hair: "#151515", hairStyle: "slick", shirt: "#2c2c3a", glasses: "sun", goldTooth: true, mustache: "thin" },
  cordelia: { skin: "#f6dcc5", hair: "#b5422a", hairStyle: "long", shirt: "#b39ddb", hat: "sunhat", pearls: true, lipstick: true },
  jack: { skin: "#e2ad84", hair: "#3b2a1a", hairStyle: "short", shirt: "#2e7d32", hat: "top", mustache: "curly" },
  bruno: { skin: "#c98d63", hair: "#1b1b1b", hairStyle: "bald", shirt: "#e67e22", beard: true },
  pam: { skin: "#f1d0b5", hair: "#8e8e8e", hairStyle: "bob", shirt: "#d7c4a3", glasses: "round" },
  dot: { skin: "#f7e0cf", hair: "#f2f2f2", hairStyle: "curly", shirt: "#6a1b9a", hat: "tiara", pearls: true, lipstick: true },
  auctioneer: { skin: "#e9b98f", hair: "#4a3020", hairStyle: "slick", shirt: "#1f2a44", hat: "bowler", mustache: "big", bowtie: "#d4a017" },
};

// Painted portraits (generated with Gemini). The SVG drawing below is the fallback.
const PAINTED = new Set(["rose", "ellis", "dave", "priya", "hank", "mei", "tiffany", "kyle", "vinnie", "cordelia", "jack", "bruno", "pam", "dot", "auctioneer"]);
const MOOD_BADGE: Record<Mood, string> = { happy: "😊", neutral: "", annoyed: "😒", angry: "😠", thinking: "🤔", smug: "😏" };

export default function Face({ k, mood = "neutral", size = 64, className = "", badged = true }: { badged?: boolean; k: string; mood?: Mood; size?: number; className?: string }) {
  if (PAINTED.has(k)) {
    const badge = MOOD_BADGE[mood];
    return (
      <span className={`relative inline-block shrink-0 ${mood === "angry" ? "animate-shake" : ""} ${className}`} style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/chars/${k}.png`} alt="" draggable={false} className="w-full h-full object-contain object-bottom select-none" />
        {badged && badge && (
          <span key={mood} className="absolute top-0.5 right-0.5 rounded-full bg-stone-900 border border-amber-300/60 leading-none flex items-center justify-center animate-pop shadow" style={{ width: Math.max(20, size * 0.3), height: Math.max(20, size * 0.3), fontSize: Math.max(12, size * 0.19) }}>{badge}</span>
        )}
      </span>
    );
  }
  const L = LOOKS[k] ?? LOOKS.kyle;
  const shade = "rgba(0,0,0,0.12)";

  // Eyebrows tilt with mood.
  const brow = {
    happy: { l: "M33 37 Q39 33 45 36", r: "M55 36 Q61 33 67 37" },
    neutral: { l: "M33 38 L45 37", r: "M55 37 L67 38" },
    annoyed: { l: "M33 37 L45 39", r: "M55 39 L67 37" },
    angry: { l: "M33 34 L46 40", r: "M54 40 L67 34" },
    thinking: { l: "M33 36 Q39 32 45 35", r: "M55 38 L67 38" },
    smug: { l: "M33 38 L45 37", r: "M55 35 Q61 32 67 36" },
  }[mood];

  // Mouth shapes.
  const mouth = {
    happy: <path d="M38 64 Q50 76 62 64 Q50 70 38 64 Z" fill="#7a2a2a" stroke="#5a1a1a" strokeWidth="1.5" />,
    neutral: <path d="M41 66 L59 66" stroke="#5a1a1a" strokeWidth="2.5" strokeLinecap="round" />,
    annoyed: <path d="M40 68 Q50 63 60 68" fill="none" stroke="#5a1a1a" strokeWidth="2.5" strokeLinecap="round" />,
    angry: <path d="M39 70 Q50 60 61 70 Z" fill="#7a2a2a" stroke="#5a1a1a" strokeWidth="1.5" />,
    thinking: <ellipse cx="54" cy="67" rx="3.5" ry="3" fill="#7a2a2a" />,
    smug: <path d="M40 66 Q52 72 61 62" fill="none" stroke="#5a1a1a" strokeWidth="2.5" strokeLinecap="round" />,
  }[mood];

  const pupilDy = mood === "thinking" ? -2.5 : 0;
  const pupilDx = mood === "thinking" ? 1.5 : mood === "smug" ? 1 : 0;
  const eyeRy = mood === "angry" ? 3.2 : mood === "annoyed" ? 3.8 : mood === "smug" ? 3.5 : 5;

  return (
    <svg viewBox="0 0 100 110" width={size} height={size * 1.1} className={className} aria-hidden="true">
      {/* hair behind the head */}
      {L.hairStyle === "long" && <path d="M20 50 Q18 92 30 98 L70 98 Q82 92 80 50 Q80 18 50 16 Q20 18 20 50 Z" fill={L.hair} />}
      {L.hairStyle === "curly" && [24, 34, 66, 76].map((x) => <circle key={x} cx={x} cy={62} r={9} fill={L.hair} />)}

      {/* shoulders and neck */}
      <path d="M14 110 Q16 88 50 86 Q84 88 86 110 Z" fill={L.shirt} />
      <rect x="43" y="74" width="14" height="14" rx="4" fill={L.skin} />
      <path d="M43 84 Q50 89 57 84 L57 88 Q50 92 43 88 Z" fill={shade} />
      {L.pearls && [36, 42, 48, 54, 60, 66].map((x, i) => <circle key={x} cx={x} cy={90 + (i === 0 || i === 5 ? -1 : i === 1 || i === 4 ? 1 : 2)} r={2.4} fill="#fffaf0" stroke="#d8cfc0" strokeWidth="0.6" />)}
      {L.bowtie && <path d="M42 88 L50 92 L42 96 Z M58 88 L50 92 L58 96 Z" fill={L.bowtie} />}

      {/* ears and head */}
      <circle cx="22" cy="54" r="6" fill={L.skin} />
      <circle cx="78" cy="54" r="6" fill={L.skin} />
      {L.earrings && <><circle cx="22" cy="62" r="2.5" fill="#f5c542" /><circle cx="78" cy="62" r="2.5" fill="#f5c542" /></>}
      <ellipse cx="50" cy="52" rx="28" ry="31" fill={L.skin} />
      <ellipse cx="50" cy="70" rx="20" ry="9" fill={shade} opacity="0.35" />

      {/* hair on top */}
      {L.hairStyle === "short" && <path d="M22 46 Q22 18 50 18 Q78 18 78 46 Q72 30 50 29 Q30 30 22 46 Z" fill={L.hair} />}
      {L.hairStyle === "long" && <path d="M22 50 Q20 18 50 18 Q80 18 78 50 Q70 28 52 27 Q40 34 22 50 Z" fill={L.hair} />}
      {L.hairStyle === "bob" && <path d="M20 60 Q16 18 50 17 Q84 18 80 60 L74 60 Q74 32 50 31 Q26 32 26 60 Z" fill={L.hair} />}
      {L.hairStyle === "bun" && <><circle cx="50" cy="14" r="9" fill={L.hair} /><path d="M22 46 Q22 19 50 19 Q78 19 78 46 Q70 30 50 30 Q30 30 22 46 Z" fill={L.hair} /></>}
      {L.hairStyle === "spiky" && <path d="M22 44 L26 22 L34 32 L40 14 L48 28 L56 12 L62 28 L70 16 L74 32 L78 44 Q70 31 50 30 Q30 31 22 44 Z" fill={L.hair} />}
      {L.hairStyle === "slick" && <path d="M22 44 Q24 18 52 18 Q80 20 78 44 Q76 28 58 27 Q38 26 22 44 Z" fill={L.hair} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />}
      {L.hairStyle === "curly" && [30, 40, 50, 60, 70].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 22 : 25} r={9} fill={L.hair} />)}
      {L.hairStyle === "bald" && <ellipse cx="42" cy="30" rx="8" ry="4" fill="rgba(255,255,255,0.25)" />}

      {/* eyes */}
      {L.glasses !== "sun" && <>
        <ellipse cx="40" cy="48" rx="5" ry={eyeRy} fill="#fff" />
        <ellipse cx="60" cy="48" rx="5" ry={eyeRy} fill="#fff" />
        <circle cx={40 + pupilDx} cy={48 + pupilDy} r="2.7" fill="#2b1d14" />
        <circle cx={60 + pupilDx} cy={48 + pupilDy} r="2.7" fill="#2b1d14" />
      </>}
      <path d={brow.l} stroke={L.hairStyle === "bald" ? "#3a2a1a" : L.hair === "#f2f2f2" || L.hair === "#d9d9d9" ? "#9e9e9e" : L.hair} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d={brow.r} stroke={L.hairStyle === "bald" ? "#3a2a1a" : L.hair === "#f2f2f2" || L.hair === "#d9d9d9" ? "#9e9e9e" : L.hair} strokeWidth="3" fill="none" strokeLinecap="round" />

      {/* glasses */}
      {L.glasses === "round" && <g fill="none" stroke="#3a2a1a" strokeWidth="1.8"><circle cx="40" cy="48" r="8" /><circle cx="60" cy="48" r="8" /><path d="M48 48 L52 48" /></g>}
      {L.glasses === "half" && <g fill="none" stroke="#3a2a1a" strokeWidth="1.8"><path d="M32 49 L48 49 Q47 56 40 56 Q33 56 32 49 Z" /><path d="M52 49 L68 49 Q67 56 60 56 Q53 56 52 49 Z" /></g>}
      {L.glasses === "sun" && <g><path d="M30 44 L48 44 Q48 54 39 54 Q30 54 30 44 Z" fill="#111" /><path d="M52 44 L70 44 Q70 54 61 54 Q52 54 52 44 Z" fill="#111" /><path d="M48 46 L52 46" stroke="#111" strokeWidth="2" /><path d="M33 46 L38 46" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" /></g>}

      {/* nose and cheeks */}
      <path d="M50 52 Q46 60 50 61 Q53 61 52 59" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="1.6" strokeLinecap="round" />
      {(mood === "happy" || mood === "angry") && <><ellipse cx="33" cy="60" rx="5" ry="3" fill={mood === "angry" ? "#e74c3c" : "#ff8a80"} opacity="0.45" /><ellipse cx="67" cy="60" rx="5" ry="3" fill={mood === "angry" ? "#e74c3c" : "#ff8a80"} opacity="0.45" /></>}

      {/* beard, mustache, mouth */}
      {L.beard && <path d="M24 56 Q26 86 50 88 Q74 86 76 56 Q70 70 62 70 Q50 74 38 70 Q30 70 24 56 Z" fill={L.hair} />}
      {L.lipstick ? <g style={{ filter: "hue-rotate(-20deg) saturate(1.6)" }}>{mouth}</g> : mouth}
      {L.goldTooth && mood !== "neutral" && mood !== "thinking" && <rect x="52" y="64" width="4" height="4" fill="#f5c542" />}
      {L.mustache === "thin" && <path d="M40 61 Q50 57 60 61" stroke={L.hair} strokeWidth="2.5" fill="none" strokeLinecap="round" />}
      {L.mustache === "big" && <path d="M36 62 Q42 55 50 59 Q58 55 64 62 Q57 61 50 62 Q43 61 36 62 Z" fill={L.hair} />}
      {L.mustache === "curly" && <path d="M50 59 Q42 56 38 60 Q34 64 31 59 M50 59 Q58 56 62 60 Q66 64 69 59" stroke={L.hair} strokeWidth="2.5" fill="none" strokeLinecap="round" />}

      {/* hats */}
      {L.hat === "cowboy" && <g fill="#8d5a2b"><ellipse cx="50" cy="28" rx="40" ry="7" /><path d="M30 28 Q30 6 50 8 Q70 6 70 28 Z" /><rect x="30" y="22" width="40" height="4" fill="#4a2c12" /></g>}
      {L.hat === "top" && <g fill="#1b1b1b"><ellipse cx="50" cy="24" rx="30" ry="5" /><rect x="34" y="-6" width="32" height="30" rx="2" /><rect x="34" y="16" width="32" height="5" fill="#8e1b1b" /></g>}
      {L.hat === "sunhat" && <g><ellipse cx="50" cy="26" rx="44" ry="9" fill="#f3e2b3" /><path d="M28 26 Q30 6 50 6 Q70 6 72 26 Z" fill="#f3e2b3" /><rect x="29" y="19" width="42" height="5" fill="#c2185b" /><circle cx="70" cy="20" r="5" fill="#ff80ab" /></g>}
      {L.hat === "grad" && <g fill="#1b1b1b"><path d="M14 22 L50 10 L86 22 L50 34 Z" /><rect x="34" y="24" width="32" height="8" /><path d="M80 22 L82 38" stroke="#f5c542" strokeWidth="2" /><circle cx="82" cy="39" r="2.5" fill="#f5c542" /></g>}
      {L.hat === "tiara" && <g fill="#f5c542" stroke="#c9a227" strokeWidth="0.8"><path d="M32 22 L36 10 L42 18 L50 6 L58 18 L64 10 L68 22 Z" /><circle cx="50" cy="12" r="2.5" fill="#e91e63" /></g>}
      {L.hat === "bowler" && <g fill="#2b2b2b"><ellipse cx="50" cy="26" rx="33" ry="5" /><path d="M30 26 Q30 4 50 4 Q70 4 70 26 Z" /><rect x="30" y="20" width="40" height="4" fill="#8e1b1b" /></g>}
    </svg>
  );
}
