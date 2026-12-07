import { describe, expect, it } from 'vitest';
import { NUMERALS, signLayout } from './signLayout';

const VIEW = { width: 1440, height: 900 };

describe('the numeral table', () => {
  it('holds the ten numerals as 7 rows of 5 points, no two alike', () => {
    expect(Object.keys(NUMERALS).sort()).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    for (const rows of Object.values(NUMERALS)) {
      expect(rows).toHaveLength(7);
      for (const row of rows) expect(row).toMatch(/^[01]{5}$/);
    }
    const shapes = Object.values(NUMERALS).map((rows) => rows.join(''));
    expect(new Set(shapes).size).toBe(10);
  });
});

describe('signLayout', () => {
  it('lights one bulb per lit point of each numeral', () => {
    const lit = (char: string) => NUMERALS[char].join('').split('1').length - 1;
    expect(signLayout('2027', VIEW).bulbs).toHaveLength(lit('2') * 2 + lit('0') + lit('7'));
  });

  it('keys a bulb by its numeral cell and grid point, so a numeral that stays keeps its keys', () => {
    // The numeral right of center, identified by place, not by key.
    const ones = (text: string) => signLayout(text, VIEW).bulbs
      .filter((bulb) => bulb.x > VIEW.width / 2)
      .map((bulb) => [bulb.key, bulb.index]);
    expect(ones('29').length).toBeGreaterThan(0);
    expect(ones('29')).toEqual(ones('19'));
    const keys = signLayout('2027', VIEW).bulbs.map((bulb) => bulb.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('centers the board and the numerals at the bottom of the window, above its edge', () => {
    const { board, bulbs, posts } = signLayout('2027', VIEW);
    expect(board.x + board.width / 2).toBeCloseTo(VIEW.width / 2);
    expect(board.y + board.height).toBeLessThan(VIEW.height);
    const xs = bulbs.map((bulb) => bulb.x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(VIEW.width / 2);
    for (const bulb of bulbs) {
      expect(bulb.x).toBeGreaterThan(board.x);
      expect(bulb.x).toBeLessThan(board.x + board.width);
      expect(bulb.y).toBeGreaterThan(board.y);
      expect(bulb.y).toBeLessThan(board.y + board.height);
    }
    for (const post of posts) expect(post.y + post.height).toBe(VIEW.height);
  });

  it('centers the board in the mobile footer above its copyright line', () => {
    const phone = { width: 375, height: 812 };
    const { board } = signLayout('2027', phone);
    expect(board.y + board.height / 2).toBeCloseTo(phone.height - 49.5);
    expect(board.x + board.width / 2).toBeCloseTo(phone.width / 2);
  });

  it('follows the shared scene scale', () => {
    const full = signLayout('2027', { width: 1100, height: 900 }).board.width;
    expect(signLayout('2027', { width: 550, height: 900 }).board.width).toBeCloseTo(full / 2);
  });
});
