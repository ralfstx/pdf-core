import { describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import type { Color } from './colors.ts';
import type { ColorStop } from './pdf-function.ts';
import { buildStopsFunction } from './pdf-function.ts';

const red: Color = { colorSpace: 'DeviceRGB', components: [1, 0, 0] };
const green: Color = { colorSpace: 'DeviceRGB', components: [0, 1, 0] };
const blue: Color = { colorSpace: 'DeviceRGB', components: [0, 0, 1] };

describe('buildStopsFunction', () => {
  describe('with two stops', () => {
    it('creates a type 2 function', () => {
      const fn = buildStopsFunction([stop(0, red), stop(1, blue)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(2));
      expect(fn.get('Domain')).toEqual(PDFArray.of([0, 1]));
      expect(fn.get('C0')).toEqual(PDFArray.of([1, 0, 0]));
      expect(fn.get('C1')).toEqual(PDFArray.of([0, 0, 1]));
      expect(fn.get('N')).toEqual(PDFNumber.of(1));
    });

    it('supports single-component color spaces', () => {
      const fn = buildStopsFunction([
        stop(0, { colorSpace: 'DeviceGray', components: [0] }),
        stop(1, { colorSpace: 'DeviceGray', components: [1] }),
      ]);

      expect(fn.get('C0')).toEqual(PDFArray.of([0]));
      expect(fn.get('C1')).toEqual(PDFArray.of([1]));
    });
  });

  describe('with more than two stops', () => {
    it('creates a type 3 stitching function', () => {
      const fn = buildStopsFunction([stop(0, red), stop(0.25, green), stop(1, blue)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(3));
      expect(fn.get('Domain')).toEqual(PDFArray.of([0, 1]));
      expect(fn.get('Bounds')).toEqual(PDFArray.of([0.25]));
      expect(fn.get('Encode')).toEqual(PDFArray.of([0, 1, 0, 1]));
    });

    it('creates a type 2 function per segment', () => {
      const fn = buildStopsFunction([stop(0, red), stop(0.25, green), stop(1, blue)]);

      const functions = fn.get('Functions') as PDFArray;
      expect(functions.size()).toBe(2);
      const first = functions.at(0) as PDFDict;
      expect(first.get('FunctionType')).toEqual(PDFNumber.of(2));
      expect(first.get('C0')).toEqual(PDFArray.of([1, 0, 0]));
      expect(first.get('C1')).toEqual(PDFArray.of([0, 1, 0]));
      const second = functions.at(1) as PDFDict;
      expect(second.get('C0')).toEqual(PDFArray.of([0, 1, 0]));
      expect(second.get('C1')).toEqual(PDFArray.of([0, 0, 1]));
    });
  });

  describe('padding', () => {
    it('pads a missing first stop with a constant segment', () => {
      const fn = buildStopsFunction([stop(0.5, red), stop(1, blue)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(3));
      expect(fn.get('Bounds')).toEqual(PDFArray.of([0.5]));
      const functions = fn.get('Functions') as PDFArray;
      const first = functions.at(0) as PDFDict;
      expect(first.get('C0')).toEqual(PDFArray.of([1, 0, 0]));
      expect(first.get('C1')).toEqual(PDFArray.of([1, 0, 0]));
    });

    it('pads a missing last stop with a constant segment', () => {
      const fn = buildStopsFunction([stop(0, red), stop(0.5, blue)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(3));
      expect(fn.get('Bounds')).toEqual(PDFArray.of([0.5]));
      const functions = fn.get('Functions') as PDFArray;
      const last = functions.at(1) as PDFDict;
      expect(last.get('C0')).toEqual(PDFArray.of([0, 0, 1]));
      expect(last.get('C1')).toEqual(PDFArray.of([0, 0, 1]));
    });
  });

  describe('hard transitions', () => {
    it('skips zero-width segments', () => {
      const fn = buildStopsFunction([stop(0, red), stop(0.5, red), stop(0.5, blue), stop(1, blue)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(3));
      expect(fn.get('Bounds')).toEqual(PDFArray.of([0.5]));
      const functions = fn.get('Functions') as PDFArray;
      expect(functions.size()).toBe(2);
    });

    it('creates a type 2 function when a single segment remains', () => {
      const fn = buildStopsFunction([stop(0, red), stop(0, green), stop(1, blue)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(2));
      expect(fn.get('C0')).toEqual(PDFArray.of([0, 1, 0]));
      expect(fn.get('C1')).toEqual(PDFArray.of([0, 0, 1]));
    });
  });

  describe('with a single stop', () => {
    it('creates a constant type 2 function', () => {
      const fn = buildStopsFunction([stop(0.5, red)]);

      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(2));
      expect(fn.get('C0')).toEqual(PDFArray.of([1, 0, 0]));
      expect(fn.get('C1')).toEqual(PDFArray.of([1, 0, 0]));
    });
  });

  describe('validation', () => {
    it('throws for empty stops', () => {
      expect(() => buildStopsFunction([])).toThrow(new TypeError('At least one color stop is required'));
    });

    it('throws for offsets outside [0, 1]', () => {
      expect(() => buildStopsFunction([stop(-0.1, red), stop(1, blue)])).toThrow(
        new TypeError('Stop offset must be in the range [0, 1], got -0.1'),
      );
      expect(() => buildStopsFunction([stop(0, red), stop(1.1, blue)])).toThrow(
        new TypeError('Stop offset must be in the range [0, 1], got 1.1'),
      );
      expect(() => buildStopsFunction([stop(NaN, red)])).toThrow(
        new TypeError('Stop offset must be in the range [0, 1], got NaN'),
      );
    });

    it('throws for opacities outside [0, 1]', () => {
      expect(() => buildStopsFunction([{ offset: 0, color: red, opacity: 1.5 }])).toThrow(
        new TypeError('Stop opacity must be in the range [0, 1], got 1.5'),
      );
      expect(() => buildStopsFunction([{ offset: 0, color: red, opacity: NaN }])).toThrow(
        new TypeError('Stop opacity must be in the range [0, 1], got NaN'),
      );
    });

    it('throws for decreasing offsets', () => {
      expect(() => buildStopsFunction([stop(0.5, red), stop(0.25, blue)])).toThrow(
        new TypeError('Stop offsets must be non-decreasing'),
      );
    });

    it('throws for invalid colors', () => {
      expect(() => buildStopsFunction([stop(0, { colorSpace: 'DeviceRGB', components: [1, 0] })])).toThrow(
        new TypeError('Expected 3 color components, got 2'),
      );
    });

    it('throws for mixed color spaces', () => {
      expect(() => buildStopsFunction([stop(0, red), stop(1, { colorSpace: 'DeviceGray', components: [1] })])).toThrow(
        new TypeError('All color stops must use the same color space'),
      );
    });
  });
});

function stop(offset: number, color: Color): ColorStop {
  return { offset, color };
}
