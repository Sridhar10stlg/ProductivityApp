import { BRISTOL_STYLE } from '../utils/ibsStyle';

interface BristolGlyphProps {
  type: number;
  width?: number;
}

const INK = '#3b3b3b';

// A small drawing per Bristol type. They are deliberately simple and abstract: separate lumps, a lumpy log,
// a cracked log, a smooth log, soft blobs, mushy ragged pieces, liquid.
export function BristolGlyph({ type, width = 56 }: BristolGlyphProps) {
  const fill = BRISTOL_STYLE[type]?.color ?? '#999';
  const common = { fill, stroke: INK, strokeWidth: 1.5, strokeLinejoin: 'round' as const };

  let shape: JSX.Element;
  switch (type) {
    case 1:
      shape = (
        <g {...common}>
          <circle cx="9" cy="14" r="4.5" />
          <circle cx="19" cy="9" r="4" />
          <circle cx="24" cy="20" r="4.5" />
          <circle cx="34" cy="12" r="4" />
          <circle cx="40" cy="21" r="4" />
        </g>
      );
      break;
    case 2:
      shape = (
        <g {...common}>
          <rect x="5" y="10" width="38" height="13" rx="6.5" />
          <circle cx="14" cy="10" r="3.2" />
          <circle cx="25" cy="23" r="3.2" />
          <circle cx="35" cy="10" r="3.2" />
        </g>
      );
      break;
    case 3:
      shape = (
        <g>
          <rect x="5" y="9" width="38" height="14" rx="7" {...common} />
          <path d="M14 9 L17 15 M25 9 L22 14 M33 23 L30 17" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </g>
      );
      break;
    case 4:
      shape = <rect x="5" y="9" width="38" height="14" rx="7" {...common} />;
      break;
    case 5:
      shape = (
        <g {...common}>
          <ellipse cx="12" cy="16" rx="7" ry="6" />
          <ellipse cx="25" cy="13" rx="7" ry="6" />
          <ellipse cx="37" cy="18" rx="6.5" ry="5.5" />
        </g>
      );
      break;
    case 6:
      shape = <path d="M5 21 L8 13 L14 17 L19 9 L25 16 L30 10 L36 16 L43 13 L41 23 L31 25 L20 24 L10 25 Z" {...common} />;
      break;
    default:
      shape = (
        <g>
          <path d="M4 19 Q10 11 16 19 T28 19 T44 19" fill="none" stroke={fill} strokeWidth="5" strokeLinecap="round" />
          <path d="M4 19 Q10 11 16 19 T28 19 T44 19" fill="none" stroke={INK} strokeWidth="1" strokeLinecap="round" />
          <circle cx="14" cy="26" r="1.8" fill={fill} stroke={INK} strokeWidth="1" />
          <circle cx="30" cy="27" r="1.8" fill={fill} stroke={INK} strokeWidth="1" />
        </g>
      );
  }

  return (
    <svg viewBox="0 0 48 32" width={width} height={(width * 32) / 48} role="img" aria-label={`Bristol type ${type}`}>
      {shape}
    </svg>
  );
}
