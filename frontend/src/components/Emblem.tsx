/**
 * The site's mark, drawn from common Rajput symbols rather than any one family's crest:
 * two crossed talwars behind a round dhal (shield) with four bosses, a rising sun (Suryavanshi) at its
 * heart, and a small mukut (crown) above. Kesari, red and gold; no lettering.
 */
const RAYS = Array.from({ length: 16 }, (_, i) => (i * 360) / 16);

export default function Emblem({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Rajput Nadoda Parivar" className={className}>
      <defs>
        <radialGradient id="emb-shield" cx="0.5" cy="0.42" r="0.6">
          <stop offset="0" stopColor="#d9480f" />
          <stop offset="0.65" stopColor="#a61e1e" />
          <stop offset="1" stopColor="#6e1010" />
        </radialGradient>
        <linearGradient id="emb-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe8a3" />
          <stop offset="0.5" stopColor="#f2b632" />
          <stop offset="1" stopColor="#c27c0e" />
        </linearGradient>
        <linearGradient id="emb-steel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fdfbf5" />
          <stop offset="1" stopColor="#c9c3b6" />
        </linearGradient>
      </defs>

      {/* crossed talwars: curved blades behind the shield, hilts at the bottom */}
      {[1, -1].map((dir) => (
        <g key={dir} transform={`translate(60 60) scale(${dir} 1) rotate(-38)`}>
          <path d="M-1 -58 Q 9 -30 3.5 0 L 3.5 30 L -3.5 30 L -3.5 0 Q 1 -30 -1 -58 Z" fill="url(#emb-steel)" stroke="#8a8170" strokeWidth="0.8" />
          <rect x="-10" y="30" width="18" height="3.2" rx="1.6" fill="url(#emb-gold)" />
          <rect x="-2.2" y="33" width="4.4" height="11" rx="1.5" fill="#7a1410" />
          <circle cx="0" cy="46.5" r="3.4" fill="url(#emb-gold)" />
        </g>
      ))}

      {/* dhal (shield) */}
      <circle cx="60" cy="64" r="28" fill="url(#emb-shield)" stroke="url(#emb-gold)" strokeWidth="3.5" />
      <circle cx="60" cy="64" r="23" fill="none" stroke="#ffe8a3" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="2 2.6" />

      {/* sun */}
      <g stroke="url(#emb-gold)" strokeWidth="2.4" strokeLinecap="round">
        {RAYS.map((a) => {
          const r1 = 9.5, r2 = a % 45 === 0 ? 17.5 : 14.5;
          const t = (a * Math.PI) / 180;
          return <line key={a} x1={60 + r1 * Math.cos(t)} y1={64 + r1 * Math.sin(t)} x2={60 + r2 * Math.cos(t)} y2={64 + r2 * Math.sin(t)} />;
        })}
      </g>
      <circle cx="60" cy="64" r="8" fill="url(#emb-gold)" stroke="#fff3d6" strokeWidth="1" />

      {/* four bosses of the dhal */}
      {[45, 135, 225, 315].map((a) => {
        const t = (a * Math.PI) / 180;
        return <circle key={a} cx={60 + 20 * Math.cos(t)} cy={64 + 20 * Math.sin(t)} r="2.6" fill="url(#emb-gold)" stroke="#7a1410" strokeWidth="0.6" />;
      })}

      {/* mukut (crown) */}
      <path d="M44 30 L47 19 L53 26 L60 14 L67 26 L73 19 L76 30 Z" fill="url(#emb-gold)" stroke="#a6650a" strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="60" cy="13" r="2.4" fill="#d9480f" stroke="url(#emb-gold)" strokeWidth="1" />
      <circle cx="47" cy="18.5" r="1.6" fill="#d9480f" />
      <circle cx="73" cy="18.5" r="1.6" fill="#d9480f" />
    </svg>
  );
}
