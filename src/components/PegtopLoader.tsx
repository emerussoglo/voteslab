import React, { useId } from 'react';

interface PegtopLoaderProps {
  label?: string;
  scale?: number;
  className?: string;
}

const STAR_PATH =
  'M63,37c-6.7-4-4-27-13-27s-6.3,23-13,27-27,4-27,13,20.3,9,27,13,4,27,13,27,6.3-23,13-27,27-4,27-13-20.3-9-27-13Z';

export const PegtopLoader: React.FC<PegtopLoaderProps> = ({ label, scale = 0.5, className = '' }) => {
  const rawId = useId();
  const baseId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const pieces = [
    { key: 'one', animClass: 'pegtop-one' },
    { key: 'two', animClass: 'pegtop-two' },
    { key: 'three', animClass: 'pegtop-three' },
  ];

  return (
    <div
      className={`pegtop-loader-container ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-label={label || 'Chargement en cours'}
    >
      <div className="pegtop-loader-stage" style={{ width: Math.round(120 * scale), height: Math.round(120 * scale) }}>
        <div className="loader" style={{ transform: `scale(${scale})` }}>
          {pieces.map((p) => {
            const pfx = `${baseId}-${p.key}`;
            const shineId = `${pfx}-shine`;
            const maskId = `${pfx}-mask`;
            const g1Id = `${pfx}-g1`;
            const g2Id = `${pfx}-g2`;
            const g3Id = `${pfx}-g3`;
            const g4Id = `${pfx}-g4`;
            const g5Id = `${pfx}-g5`;

            return (
              <svg key={p.key} className={p.animClass} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
                <defs>
                  <filter id={shineId}>
                    <feGaussianBlur stdDeviation="3" />
                  </filter>
                  <mask id={maskId}>
                    <path d={STAR_PATH} fill="white" />
                  </mask>
                  <radialGradient
                    id={g1Id}
                    cx="50"
                    cy="66"
                    fx="50"
                    fy="66"
                    r="30"
                    gradientTransform="translate(0 35) scale(1 0.5)"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="black" stopOpacity="0.3" />
                    <stop offset="50%" stopColor="black" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="black" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={g2Id} cx="55" cy="20" fx="55" fy="20" r="30" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="white" stopOpacity="0.3" />
                    <stop offset="50%" stopColor="white" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="white" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={g3Id} cx="85" cy="50" fx="85" fy="50" r="30" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="white" stopOpacity="0.3" />
                    <stop offset="50%" stopColor="white" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="white" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient
                    id={g4Id}
                    cx="50"
                    cy="58"
                    fx="50"
                    fy="58"
                    r="60"
                    gradientTransform="translate(0 47) scale(1 0.2)"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="white" stopOpacity="0.3" />
                    <stop offset="50%" stopColor="white" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="white" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id={g5Id} x1="50" y1="90" x2="50" y2="10" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="black" stopOpacity="0.2" />
                    <stop offset="40%" stopColor="black" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <g>
                  <path d={STAR_PATH} fill="currentColor" />
                  <path d={STAR_PATH} fill={`url(#${g1Id})`} />
                  <path
                    d={STAR_PATH}
                    fill="none"
                    stroke="white"
                    opacity="0.3"
                    strokeWidth="3"
                    filter={`url(#${shineId})`}
                    mask={`url(#${maskId})`}
                  />
                  <path d={STAR_PATH} fill={`url(#${g2Id})`} />
                  <path d={STAR_PATH} fill={`url(#${g3Id})`} />
                  <path d={STAR_PATH} fill={`url(#${g4Id})`} />
                  <path d={STAR_PATH} fill={`url(#${g5Id})`} />
                </g>
              </svg>
            );
          })}
        </div>
      </div>
      {label && <span className="pegtop-loader-label">{label}</span>}
    </div>
  );
};
