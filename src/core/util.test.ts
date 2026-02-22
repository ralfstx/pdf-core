import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PDFBool } from './pdf-bool.ts';
import { PDFName } from './pdf-name.ts';
import { PDFNull } from './pdf-null.ts';
import { PDFNumber } from './pdf-number.ts';
import { PDFString } from './pdf-string.ts';
import { computeHash, formatISO8601Date, formatPDFDate, toPDFObject } from './utils.ts';

describe('toPDFObject', () => {
  it('converts string to PDFName', () => {
    expect(toPDFObject('foo')).toEqual(PDFName.of('foo'));
  });

  it('converts number to PDFNumber', () => {
    expect(toPDFObject(23)).toEqual(PDFNumber.of(23));
  });

  it('converts boolean to PDFBool', () => {
    expect(toPDFObject(true)).toEqual(PDFBool.True);
  });

  it('converts null to PDFNull', () => {
    expect(toPDFObject(null)).toBeInstanceOf(PDFNull);
  });

  it('returns PDFObject', () => {
    const object = PDFString.of('Foo');

    expect(toPDFObject(object)).toBe(object);
  });
});

describe('formatPDFDate', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'UTC');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('formats UTC date with Z suffix', () => {
    const date = new Date('2025-01-15T10:30:45Z');

    expect(formatPDFDate(date)).toBe('D:20250115103045Z');
  });

  it('zero-pads single-digit month and day', () => {
    const date = new Date('2025-03-05T08:02:09Z');

    expect(formatPDFDate(date)).toBe('D:20250305080209Z');
  });

  it('formats midnight correctly', () => {
    const date = new Date('2025-12-31T00:00:00Z');

    expect(formatPDFDate(date)).toBe('D:20251231000000Z');
  });

  it('includes timezone offset for non-UTC timezone', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata');

    const date = new Date('2025-01-15T10:30:45Z');

    expect(formatPDFDate(date)).toBe("D:20250115160045+05'30'");
  });

  it('throws on invalid date', () => {
    expect(() => formatPDFDate(new Date('invalid'))).toThrow(/Invalid Date/);
  });
});

describe('formatISO8601Date', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'UTC');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('formats UTC date with Z suffix', () => {
    const date = new Date('2025-01-15T10:30:45Z');

    expect(formatISO8601Date(date)).toBe('2025-01-15T10:30:45Z');
  });

  it('zero-pads single-digit month and day', () => {
    const date = new Date('2025-03-05T08:02:09Z');

    expect(formatISO8601Date(date)).toBe('2025-03-05T08:02:09Z');
  });

  it('formats midnight correctly', () => {
    const date = new Date('2025-12-31T00:00:00Z');

    expect(formatISO8601Date(date)).toBe('2025-12-31T00:00:00Z');
  });

  it('includes timezone offset for non-UTC timezone', () => {
    vi.stubEnv('TZ', 'Asia/Kolkata');

    const date = new Date('2025-01-15T10:30:45Z');

    expect(formatISO8601Date(date)).toBe('2025-01-15T16:00:45+05:30');
  });

  it('throws on invalid date', () => {
    expect(() => formatISO8601Date(new Date('invalid'))).toThrow(/Invalid Date/);
  });
});

describe('computeHash', () => {
  it('returns 8-character hex string', () => {
    const data = new Uint8Array([1, 2, 3]);

    const result = computeHash(data);

    expect(result).toMatch(/^[0-9a-f]{8}$/);
  });

  it('returns consistent hash for same input', () => {
    const data = new Uint8Array([72, 101, 108, 108, 111]);

    expect(computeHash(data)).toBe(computeHash(data));
  });

  it('returns different hashes for different inputs', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([3, 2, 1]);

    expect(computeHash(a)).not.toBe(computeHash(b));
  });

  it('handles empty input', () => {
    const data = new Uint8Array([]);

    const result = computeHash(data);

    expect(result).toMatch(/^[0-9a-f]{8}$/);
  });
});
