import { HALO, twinkle } from './Lights';
import { useWindowSize } from './useWindowSize';
import { signLayout } from './signLayout';

/** Gold bulbs spelling `text` on a dark board, on two posts at the bottom center. */
export function YearSign({ text, motion }: { text: string; motion: boolean }) {
  const { width, height } = useWindowSize();
  const { board, posts, bulbs, bulbRadius } = signLayout(text, { width, height });
  return (
    <svg data-season-year-sign={text} className="absolute left-0 top-0" width={width} height={height}>
      {posts.map((post, i) => (
        <rect key={i} data-season-post="" {...post} fill="var(--season-board)" />
      ))}
      <rect data-season-board="" {...board} rx={board.corner} fill="var(--season-board)" />
      {bulbs.map((bulb) => (
        <g key={bulb.key} data-season-bulb="" style={{ color: 'var(--season-sign-gold)', ...twinkle(motion, bulb.index) }}>
          <circle cx={bulb.x} cy={bulb.y} r={bulbRadius * HALO} fill="currentColor" opacity={0.2} />
          <circle cx={bulb.x} cy={bulb.y} r={bulbRadius} fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}
