/**
 * The site's mark: a Rajputana arch (the scalloped jharokha of a fort window) under a small chhatri
 * dome and rising sun, in kesari and red, with ર (Rajput) at its heart.
 */
export default function Emblem({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 100 115" role="img" aria-label="રાજપૂત નાડોદા પરિવાર" className={className}>
      <defs>
        <linearGradient id="emb-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e8590c" />
          <stop offset="0.55" stopColor="#b3261e" />
          <stop offset="1" stopColor="#7a1410" />
        </linearGradient>
        <linearGradient id="emb-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#d99a1e" />
        </linearGradient>
      </defs>
      {/* sun rays behind the dome */}
      <g stroke="url(#emb-gold)" strokeWidth="2.2" strokeLinecap="round">
        {[-60, -40, -20, 0, 20, 40, 60].map((a) => (
          <line key={a} x1="50" y1="14" x2={50 + 13 * Math.sin((a * Math.PI) / 180)} y2={14 - 13 * Math.cos((a * Math.PI) / 180)} />
        ))}
      </g>
      {/* chhatri dome and finial */}
      <path d="M38 22 Q50 6 62 22 Z" fill="url(#emb-gold)" />
      <circle cx="50" cy="5" r="2.4" fill="url(#emb-gold)" />
      {/* scalloped Rajput arch */}
      <path
        d="M14 112 V52 Q14 44 20 42 Q19 34 26 31 Q28 24 36 24 Q42 18 50 22 Q58 18 64 24 Q72 24 74 31 Q81 34 80 42 Q86 44 86 52 V112 Z"
        fill="url(#emb-fill)"
        stroke="url(#emb-gold)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* inner border */}
      <path
        d="M22 106 V55 Q22 49 27 48 Q27 41 33 39 Q35 33 42 33 Q46 29 50 31 Q54 29 58 33 Q65 33 67 39 Q73 41 73 48 Q78 49 78 55 V106 Z"
        fill="none"
        stroke="#ffe08a"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      <text
        x="50"
        y="90"
        textAnchor="middle"
        fontFamily="'Noto Serif Gujarati', serif"
        fontWeight="700"
        fontSize="52"
        fill="#fff3d6"
      >
        ર
      </text>
    </svg>
  );
}
