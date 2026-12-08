const { toCsv, cell } = require('../src/utils/csv');

describe('csv', () => {
  test('quotes commas, quotes and newlines', () => {
    expect(cell('a,b')).toBe('"a,b"');
    expect(cell('say "hi"')).toBe('"say ""hi"""');
    expect(cell('line1\nline2')).toBe('"line1\nline2"');
  });
  test('neutralises spreadsheet formulas in text', () => {
    for (const bad of ['=SUM(A1)', '+1+1', '-2+3', '@cmd', '\tTAB']) expect(cell(bad).replace(/^"/, '')).toMatch(/^'/);
    expect(cell('=HYPERLINK("http://x","y")')).toBe(`"'=HYPERLINK(""http://x"",""y"")"`);
  });
  test('numbers (including negatives), booleans, null and dates are not mangled', () => {
    expect(cell(-5)).toBe('-5');
    expect(cell(12.5)).toBe('12.5');
    expect(cell(true)).toBe('true');
    expect(cell(null)).toBe('');
    expect(cell(undefined)).toBe('');
    expect(cell(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z');
  });
  test('builds header + rows with BOM and CRLF, in column order', () => {
    const out = toCsv([{ key: 'b', label: 'B' }, { key: 'a', label: 'A, one' }], [{ a: 1, b: 'x' }, { a: 2, b: null }]);
    expect(out).toBe('﻿B,"A, one"\r\nx,1\r\n,2\r\n');
  });
});
