import { CODE39_CHARS, code39 } from './code39';

describe('code39', () => {
  it('covers digits, letters, dash, dot and space, each nine elements with three wide', () => {
    expect(CODE39_CHARS).toHaveLength(39);
    for (const ch of CODE39_CHARS) {
      const { bars, width } = code39(ch);
      // start, character and stop: five bars each
      expect(bars).toHaveLength(15);
      // each character is 3 wide (3 units) + 6 narrow = 15 units, with a 1 unit gap between characters
      expect(width).toBe(15 * 3 + 2);
    }
  });

  it('wraps the value in start and stop characters', () => {
    const one = code39('A');
    const two = code39('AA');
    // each extra character adds 9 elements (3 wide of width 3, 6 narrow) plus one gap: 3*3 + 6 + 1 = 16
    expect(two.width - one.width).toBe(16);
  });

  it('upper-cases lot numbers so they always encode', () => {
    expect(code39('l261227-tube-01').width).toBe(code39('L261227-TUBE-01').width);
  });

  it('refuses characters Code 39 cannot carry', () => {
    expect(() => code39('LOT/1')).toThrow(/cannot encode "\/"/);
  });
});
