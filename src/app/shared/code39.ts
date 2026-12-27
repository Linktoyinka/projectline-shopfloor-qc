/**
 * Code 39 barcode encoding, the symbology most shop floor scanners read out of the box.
 * Each character is 9 elements (bar, space, bar ...), three of them wide.
 */
const PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};

export const CODE39_CHARS = Object.keys(PATTERNS).filter((c) => c !== '*');

export interface Bar {
  x: number;
  width: number;
}

/** Returns the bars to draw for a value, in narrow-module units, plus the total width. */
export function code39(value: string, wide = 3): { bars: Bar[]; width: number } {
  const text = `*${value.toUpperCase()}*`;
  const bars: Bar[] = [];
  let x = 0;
  for (const ch of text) {
    const pattern = PATTERNS[ch];
    if (!pattern) throw new Error(`Code 39 cannot encode "${ch}"`);
    [...pattern].forEach((p, i) => {
      const w = p === 'w' ? wide : 1;
      if (i % 2 === 0) bars.push({ x, width: w });
      x += w;
    });
    x += 1; // narrow gap between characters
  }
  return { bars, width: x - 1 };
}
