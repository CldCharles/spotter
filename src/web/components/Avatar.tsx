// Chibi avatar of the owner, the same character as on the portfolio (joglapv.com).
// Decorative only (aria-hidden): the text around it carries the meaning.

export type AvatarPose = 'idle' | 'wave' | 'happy';

const SKIN = '#f1c7a5';
const SHIRT = '#7a6a5d';
const ACCENT = 'var(--color-accent)';

interface AvatarProps {
  pose?: AvatarPose;
  /** Tailwind size class, e.g. "size-14". */
  className?: string;
}

export function Avatar({ pose = 'idle', className = '' }: AvatarProps) {
  return (
    <svg viewBox="0 0 200 240" className={`overflow-visible ${className}`} aria-hidden="true" focusable="false">
      <g className="avatar-bob">
        <Body />
        <LeftArm />
        <Head pose={pose} />
        <RightArm pose={pose} />
        <Sleeves />
      </g>
    </svg>
  );
}

function Body() {
  return (
    <>
      <rect x="81" y="182" width="16" height="30" rx="6" fill="#2f3a40" />
      <rect x="103" y="182" width="16" height="30" rx="6" fill="#2f3a40" />
      <ellipse cx="87" cy="213" rx="13" ry="6" fill="#1e2529" />
      <ellipse cx="113" cy="213" rx="13" ry="6" fill="#1e2529" />
      <path d="M68 152 Q100 144 132 152 Q129 170 128 184 Q100 188 72 184 Q71 170 68 152 Z" fill={SHIRT} />
      <rect x="92" y="136" width="16" height="16" rx="4" fill="#e3b593" />
      <path d="M86 148 L100 164 L93 147 Z M114 148 L100 164 L107 147 Z" fill="#94857a" />
      <path d="M100 163 L100 176" stroke="#5f5248" strokeWidth="2" />
      <circle cx="100" cy="168" r="1.8" fill="#5f5248" />
      <circle cx="100" cy="174" r="1.8" fill="#5f5248" />
    </>
  );
}

function LeftArm() {
  return (
    <>
      <path d="M70 158 Q58 176 62 192" stroke={SKIN} strokeWidth="10" strokeLinecap="round" fill="none" />
      <circle cx="62" cy="195" r="7" fill={SKIN} />
    </>
  );
}

function Head({ pose }: { pose: AvatarPose }) {
  return (
    <>
      <ellipse cx="39" cy="98" rx="9" ry="12" fill="#e9bc99" />
      <ellipse cx="161" cy="98" rx="9" ry="12" fill="#e9bc99" />
      <ellipse cx="100" cy="94" rx="61" ry="57" fill={SKIN} />
      <path d="M40 96 Q34 52 66 38 Q78 22 100 28 Q120 20 134 34 Q162 44 162 96 Q156 76 148 70 Q144 58 132 62 Q126 48 112 56 Q104 44 92 54 Q82 44 74 58 Q62 52 58 68 Q46 72 40 96 Z" fill="#8d6646" />
      <path d="M84 34 L90 16 L100 30 Z M104 28 L118 14 L120 34 Z M70 42 L68 26 L82 36 Z" fill="#8d6646" />
      <path d="M64 80 Q77 72 90 79 M110 79 Q123 72 136 80" stroke="#5c4231" strokeWidth="5" strokeLinecap="round" fill="none" />

      {pose === 'happy' ? (
        <path d="M70 99 Q78 88 86 99 M114 99 Q122 88 130 99" stroke="#3a2618" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      ) : (
        <g className="avatar-blink">
          <ellipse cx="78" cy="97" rx="9" ry="11" fill="#3a2618" />
          <ellipse cx="122" cy="97" rx="9" ry="11" fill="#3a2618" />
          <circle cx="81" cy="93" r="3.2" fill="#fff" />
          <circle cx="125" cy="93" r="3.2" fill="#fff" />
          <circle cx="75" cy="101" r="1.5" fill="#fff" />
          <circle cx="119" cy="101" r="1.5" fill="#fff" />
        </g>
      )}

      <path d="M100 104 Q104 110 99 113" stroke="#c99a7c" strokeWidth="2" strokeLinecap="round" fill="none" />
      <ellipse cx="64" cy="116" rx="8" ry="4" fill="#e8a08a" opacity={pose === 'happy' ? 0.6 : 0.45} />
      <ellipse cx="136" cy="116" rx="8" ry="4" fill="#e8a08a" opacity={pose === 'happy' ? 0.6 : 0.45} />

      {pose === 'idle' && <path d="M90 123 Q100 131 110 123" stroke="#7a3b2e" strokeWidth="3" strokeLinecap="round" fill="none" />}
      {pose === 'wave' && <path d="M89 121 Q100 134 111 121 Z" fill="#7a3b2e" />}
      {pose === 'happy' && <path d="M87 120 Q100 136 113 120 Z" fill="#7a3b2e" />}
    </>
  );
}

function RightArm({ pose }: { pose: AvatarPose }) {
  if (pose === 'wave') {
    return (
      <g className="avatar-wave">
        <path d="M130 158 Q150 146 154 120" stroke={SKIN} strokeWidth="10" strokeLinecap="round" fill="none" />
        <circle cx="155" cy="113" r="8" fill={SKIN} />
        <path d="M170 100 Q176 108 172 118 M178 94 Q186 106 180 120" stroke={ACCENT} strokeWidth="2.5" strokeLinecap="round" fill="none" />
      </g>
    );
  }
  if (pose === 'happy') {
    // Thumbs up, with a little sparkle.
    return (
      <>
        <path d="M130 158 Q150 164 157 150" stroke={SKIN} strokeWidth="10" strokeLinecap="round" fill="none" />
        <rect x="150" y="134" width="16" height="16" rx="5" fill={SKIN} />
        <rect x="154" y="120" width="6.5" height="17" rx="3.25" fill={SKIN} />
        <path d="M178 112 L180 118 L186 120 L180 122 L178 128 L176 122 L170 120 L176 118 Z" fill={ACCENT} />
      </>
    );
  }
  return (
    <>
      <path d="M130 158 Q142 176 138 192" stroke={SKIN} strokeWidth="10" strokeLinecap="round" fill="none" />
      <circle cx="138" cy="195" r="7" fill={SKIN} />
    </>
  );
}

function Sleeves() {
  return (
    <>
      <path d="M70 150 Q62 156 61 167 L73 170 Q75 160 78 153 Z" fill={SHIRT} />
      <path d="M130 150 Q138 156 139 167 L127 170 Q125 160 122 153 Z" fill={SHIRT} />
      <path d="M61 167 L73 170 M139 167 L127 170" stroke="#5f5248" strokeWidth="2" strokeLinecap="round" />
    </>
  );
}
