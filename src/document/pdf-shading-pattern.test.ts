import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { Color } from './colors.ts';
import { PDFContext } from './pdf-context.ts';
import { PDFShading } from './pdf-shading.ts';
import { PDFShadingPattern } from './pdf-shading-pattern.ts';

const red: Color = { colorSpace: 'DeviceRGB', components: [1, 0, 0] };
const blue: Color = { colorSpace: 'DeviceRGB', components: [0, 0, 1] };

describe('PDFShadingPattern', () => {
  describe('key', () => {
    it('starts with pattern: prefix', () => {
      const pattern = new PDFShadingPattern({ shading: createShading() });

      expect(pattern.key).toMatch(/^pattern:/);
    });

    it('is stable for equal options', () => {
      const shading = createShading();
      const pattern1 = new PDFShadingPattern({ shading, matrix: [1, 0, 0, 1, 10, 20] });
      const pattern2 = new PDFShadingPattern({ shading, matrix: [1, 0, 0, 1, 10, 20] });

      expect(pattern1.key).toBe(pattern2.key);
    });

    it('differs for different shadings and matrices', () => {
      const shading = createShading();
      const base = new PDFShadingPattern({ shading });
      const otherShading = new PDFShadingPattern({
        shading: PDFShading.axial({ coords: [0, 0, 50, 50], stops: [stop(0, red), stop(1, blue)] }),
      });
      const withMatrix = new PDFShadingPattern({ shading, matrix: [1, 0, 0, 1, 10, 20] });

      expect(otherShading.key).not.toBe(base.key);
      expect(withMatrix.key).not.toBe(base.key);
    });

    it('is not affected by mutation of the original matrix', () => {
      const matrix: [number, number, number, number, number, number] = [1, 0, 0, 1, 10, 20];
      const pattern = new PDFShadingPattern({ shading: createShading(), matrix });
      const originalKey = pattern.key;

      matrix[4] = 99;

      expect(pattern.key).toBe(originalKey);
    });
  });

  describe('validation', () => {
    it('throws for non-finite matrix entries', () => {
      expect(() => new PDFShadingPattern({ shading: createShading(), matrix: [1, 0, 0, 1, NaN, 20] })).toThrow(
        new TypeError('Pattern matrix entries must be finite numbers, got NaN'),
      );
    });
  });

  describe('register', () => {
    let context: PDFContext;

    beforeEach(() => {
      context = new PDFContext();
    });

    it('creates a shading pattern dictionary', () => {
      const pattern = new PDFShadingPattern({ shading: createShading() });

      const ref = pattern.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('Type')).toEqual(PDFName.of('Pattern'));
      expect(dict.get('PatternType')).toEqual(PDFNumber.of(2));
      expect(dict.get('Shading')).toBeInstanceOf(PDFRef);
      expect(dict.get('Matrix')).toBeUndefined();
    });

    it('includes the matrix when given', () => {
      const pattern = new PDFShadingPattern({ shading: createShading(), matrix: [1, 0, 0, 1, 10, 20] });

      const ref = pattern.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('Matrix')).toEqual(PDFArray.of([1, 0, 0, 1, 10, 20]));
    });

    it('references the registered shading dictionary', () => {
      const pattern = new PDFShadingPattern({ shading: createShading() });

      const ref = pattern.register(context);

      const dict = context.getObject(ref) as PDFDict;
      const shadingDict = context.getObject(dict.get('Shading') as PDFRef) as PDFDict;
      expect(shadingDict.get('ShadingType')).toEqual(PDFNumber.of(2));
    });

    it('shares the shading between patterns using the same shading', () => {
      const shading = createShading();
      const pattern1 = new PDFShadingPattern({ shading });
      const pattern2 = new PDFShadingPattern({ shading, matrix: [1, 0, 0, 1, 10, 20] });

      const ref1 = pattern1.register(context);
      const ref2 = pattern2.register(context);

      const dict1 = context.getObject(ref1) as PDFDict;
      const dict2 = context.getObject(ref2) as PDFDict;
      expect(dict1.get('Shading')).toEqual(dict2.get('Shading'));
    });
  });
});

function stop(offset: number, color: Color) {
  return { offset, color };
}

function createShading(): PDFShading {
  return PDFShading.axial({
    coords: [0, 0, 100, 100],
    stops: [stop(0, red), stop(1, blue)],
  });
}
