import { describe, expect, it } from 'vitest';

import { createTestExif } from '../../test-utils.ts';
import { parseExif } from './exif.ts';

describe('parseExif', () => {
  it.each([
    ['big-endian', false],
    ['little-endian', true],
  ])('reads resolution and orientation from %s data', (_, littleEndian) => {
    const exif = createTestExif({
      littleEndian,
      xResolution: [300, 1],
      yResolution: [1500, 10],
      resolutionUnit: 2,
      orientation: 6,
    });

    expect(parseExif(exif)).toEqual({ xResolution: 300, yResolution: 150, resolutionUnit: 2, orientation: 6 });
  });

  it('returns empty object for IFD without known tags', () => {
    expect(parseExif(createTestExif())).toEqual({});
  });

  it('ignores resolution with zero denominator', () => {
    const exif = createTestExif({ xResolution: [300, 0], yResolution: [300, 1] });

    expect(parseExif(exif)).toEqual({ yResolution: 300 });
  });

  it.each([0, 9])('ignores orientation %d', (orientation) => {
    expect(parseExif(createTestExif({ orientation }))).toEqual({});
  });

  it('returns undefined for empty data', () => {
    expect(parseExif(new Uint8Array())).toBeUndefined();
  });

  it('returns undefined for unknown byte order', () => {
    const exif = createTestExif({ orientation: 6 });
    exif[0] = 0x00;

    expect(parseExif(exif)).toBeUndefined();
  });

  it('returns undefined for wrong magic number', () => {
    const exif = createTestExif({ orientation: 6 });
    exif[3] = 43;

    expect(parseExif(exif)).toBeUndefined();
  });

  it('returns undefined for IFD offset beyond data', () => {
    const exif = createTestExif({ orientation: 6 });
    exif[7] = 0xff;

    expect(parseExif(exif)).toBeUndefined();
  });

  it('returns undefined for truncated IFD', () => {
    const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], orientation: 6 });

    expect(parseExif(exif.subarray(0, 20))).toBeUndefined();
  });

  it('keeps orientation when resolution values are cut off', () => {
    const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], orientation: 6 });

    expect(parseExif(exif.subarray(0, exif.length - 16))).toEqual({ orientation: 6 });
  });

  it('skips only the resolution tag with an offset beyond data', () => {
    const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], orientation: 6 });
    // First byte of the value offset in the XResolution entry
    exif[30] = 0xff;

    expect(parseExif(exif)).toEqual({ yResolution: 300, orientation: 6 });
  });

  it('never throws for data truncated at any length', () => {
    const exif = createTestExif({ xResolution: [300, 1], yResolution: [300, 1], orientation: 6 });

    for (let length = 0; length < exif.length; length++) {
      expect(() => parseExif(exif.subarray(0, length))).not.toThrow();
    }
  });
});
