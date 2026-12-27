import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { PDFContext } from './pdf-context.ts';

const sampleData = new Uint8Array([1, 2, 3, 4, 5]);
const otherData = new Uint8Array([10, 20, 30, 40, 50]);

describe('ICCColorSpace', () => {
  describe('constructor', () => {
    it('accepts 1 component', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 1 });
      expect(cs.numComponents).toBe(1);
    });

    it('accepts 3 components', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      expect(cs.numComponents).toBe(3);
    });

    it('accepts 4 components', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 4 });
      expect(cs.numComponents).toBe(4);
    });

    it('rejects invalid numComponents', () => {
      expect(() => ICCColorSpace.of({ data: sampleData, numComponents: 2 as 3 })).toThrow(
        'numComponents must be 1, 3, or 4',
      );
    });

    it('accepts correct range length', () => {
      const cs = ICCColorSpace.of({
        data: sampleData,
        numComponents: 3,
        range: [0, 1, 0, 1, 0, 1],
      });
      expect(cs.numComponents).toBe(3);
    });

    it('rejects wrong range length', () => {
      expect(() => ICCColorSpace.of({ data: sampleData, numComponents: 3, range: [0, 1, 0, 1] })).toThrow(
        'range must have 6 entries for 3 components',
      );
    });
  });

  describe('key', () => {
    it('starts with icc: prefix', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      expect(cs.key).toMatch(/^icc:/);
    });

    it('includes numComponents', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 1 });
      const cs3 = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      expect(cs1.key).toMatch(/^icc:1-/);
      expect(cs3.key).toMatch(/^icc:3-/);
    });

    it('produces different keys for different ranges', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 1 });
      const cs2 = ICCColorSpace.of({ data: sampleData, numComponents: 1, range: [0, 100] });
      const cs3 = ICCColorSpace.of({ data: sampleData, numComponents: 1, range: [0, 50] });
      expect(new Set([cs1.key, cs2.key, cs3.key]).size).toBe(3);
    });

    it('produces same key for identical ranges', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 1, range: [0, 100] });
      const cs2 = ICCColorSpace.of({ data: sampleData, numComponents: 1, range: [0, 100] });
      expect(cs1.key).toBe(cs2.key);
    });

    it('produces same key for the default range and no range', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      const cs2 = ICCColorSpace.of({ data: sampleData, numComponents: 3, range: [0, 1, 0, 1, 0, 1] });
      expect(cs1.key).toBe(cs2.key);
    });

    it('produces same key for identical data and numComponents', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      const cs2 = ICCColorSpace.of({ data: new Uint8Array([1, 2, 3, 4, 5]), numComponents: 3 });
      expect(cs1.key).toBe(cs2.key);
    });

    it('produces different key for different data', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      const cs2 = ICCColorSpace.of({ data: otherData, numComponents: 3 });
      expect(cs1.key).not.toBe(cs2.key);
    });

    it('produces different key for different numComponents', () => {
      const cs1 = ICCColorSpace.of({ data: sampleData, numComponents: 1 });
      const cs3 = ICCColorSpace.of({ data: sampleData, numComponents: 3 });
      expect(cs1.key).not.toBe(cs3.key);
    });
  });

  describe('register', () => {
    let context: PDFContext;

    beforeEach(() => {
      context = new PDFContext();
    });

    it('returns a reference to an [/ICCBased <stream-ref>] array', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 3 });

      const ref = cs.register(context);

      const array = context.getObject(ref) as PDFArray;
      expect(array).toBeInstanceOf(PDFArray);
      expect(array.at(0)).toEqual(PDFName.of('ICCBased'));
    });

    it('creates a stream with N entry', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 3 });

      const stream = getStream(cs, context);

      expect(stream).toBeInstanceOf(PDFStream);
      expect(stream.dict.get('N')).toEqual(PDFNumber.of(3));
    });

    it('sets Alternate to DeviceGray for 1 component', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 1 });

      const stream = getStream(cs, context);

      expect(stream.dict.get('Alternate')).toEqual(PDFName.of('DeviceGray'));
    });

    it('sets Alternate to DeviceRGB for 3 components', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 3 });

      const stream = getStream(cs, context);

      expect(stream.dict.get('Alternate')).toEqual(PDFName.of('DeviceRGB'));
    });

    it('sets Alternate to DeviceCMYK for 4 components', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 4 });

      const stream = getStream(cs, context);

      expect(stream.dict.get('Alternate')).toEqual(PDFName.of('DeviceCMYK'));
    });

    it('includes Range when provided', () => {
      const cs = ICCColorSpace.of({
        data: sampleData,
        numComponents: 3,
        range: [0, 1, 0, 0.5, 0, 1],
      });

      const stream = getStream(cs, context);

      expect(stream.dict.get('Range')).toEqual(PDFArray.of([0, 1, 0, 0.5, 0, 1]));
    });

    it('omits Range when not provided', () => {
      const cs = ICCColorSpace.of({ data: sampleData, numComponents: 3 });

      const stream = getStream(cs, context);

      expect(stream.dict.get('Range')).toBeUndefined();
    });
  });
});

function getStream(cs: ICCColorSpace, ctx: PDFContext): PDFStream {
  const arrayRef = cs.register(ctx);
  const array = ctx.getObject(arrayRef) as PDFArray;
  const streamRef = array.at(1) as PDFRef;
  return ctx.getObject(streamRef) as PDFStream;
}
