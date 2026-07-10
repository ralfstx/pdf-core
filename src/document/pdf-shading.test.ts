import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { Color } from './colors.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { PDFContext } from './pdf-context.ts';
import { PDFShading } from './pdf-shading.ts';

const red: Color = { colorSpace: 'DeviceRGB', components: [1, 0, 0] };
const blue: Color = { colorSpace: 'DeviceRGB', components: [0, 0, 1] };

describe('PDFShading', () => {
  describe('key', () => {
    it('starts with shading: prefix', () => {
      const shading = axialRedBlue();

      expect(shading.key).toMatch(/^shading:/);
    });

    it('is stable for equal options', () => {
      const shading1 = axialRedBlue();
      const shading2 = axialRedBlue();

      expect(shading1.key).toBe(shading2.key);
    });

    it('differs between axial and radial shadings', () => {
      const axial = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [stop(0, red), stop(1, blue)],
      });
      const radial = PDFShading.radial({
        coords: [0, 0, 100, 100, 0, 0],
        stops: [stop(0, red), stop(1, blue)],
      });

      expect(axial.key).not.toBe(radial.key);
    });

    it('differs for different coords, stops, and extend', () => {
      const base = axialRedBlue();
      const otherCoords = PDFShading.axial({ coords: [0, 0, 100, 50], stops: [stop(0, red), stop(1, blue)] });
      const otherStops = PDFShading.axial({ coords: [0, 0, 100, 100], stops: [stop(0, red), stop(0.5, blue)] });
      const otherExtend = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [stop(0, red), stop(1, blue)],
        extend: [false, false],
      });

      expect(otherCoords.key).not.toBe(base.key);
      expect(otherStops.key).not.toBe(base.key);
      expect(otherExtend.key).not.toBe(base.key);
    });

    it('is not affected by mutation of the original options', () => {
      const coords: [number, number, number, number] = [0, 0, 100, 100];
      const components = [1, 0, 0];
      const stops = [stop(0, { colorSpace: 'DeviceRGB', components }), stop(1, blue)];
      const shading = PDFShading.axial({ coords, stops });
      const originalKey = shading.key;

      coords[2] = 50;
      components[1] = 1;
      stops.push(stop(1, red));

      expect(shading.key).toBe(originalKey);
    });
  });

  describe('validation', () => {
    it('throws for invalid stops', () => {
      expect(() => PDFShading.axial({ coords: [0, 0, 100, 100], stops: [] })).toThrow(
        new TypeError('At least one color stop is required'),
      );
    });

    it('throws for negative radii', () => {
      expect(() => PDFShading.radial({ coords: [0, 0, -1, 0, 0, 50], stops: [stop(0, red), stop(1, blue)] })).toThrow(
        new TypeError('Shading radii must be non-negative'),
      );
    });

    it('throws for non-finite coords', () => {
      expect(() => PDFShading.axial({ coords: [0, NaN, 100, 100], stops: [stop(0, red), stop(1, blue)] })).toThrow(
        new TypeError('Shading coords must be finite numbers, got NaN'),
      );
      expect(() =>
        PDFShading.radial({ coords: [0, 0, Infinity, 0, 0, 50], stops: [stop(0, red), stop(1, blue)] }),
      ).toThrow(new TypeError('Shading coords must be finite numbers, got Infinity'));
    });
  });

  describe('register', () => {
    let context: PDFContext;

    beforeEach(() => {
      context = new PDFContext();
    });

    it('creates an axial shading dictionary', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [stop(0, red), stop(1, blue)],
      });

      const ref = shading.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('ShadingType')).toEqual(PDFNumber.of(2));
      expect(dict.get('ColorSpace')).toEqual(PDFName.of('DeviceRGB'));
      expect(dict.get('Coords')).toEqual(PDFArray.of([0, 0, 100, 100]));
      expect(dict.get('Extend')).toEqual(PDFArray.of([true, true]));
      const fn = dict.get('Function') as PDFDict;
      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(2));
    });

    it('creates a radial shading dictionary', () => {
      const shading = PDFShading.radial({
        coords: [50, 50, 0, 50, 50, 40],
        stops: [stop(0, red), stop(1, blue)],
        extend: [true, false],
      });

      const ref = shading.register(context);

      const dict = context.getObject(ref) as PDFDict;
      expect(dict.get('ShadingType')).toEqual(PDFNumber.of(3));
      expect(dict.get('Coords')).toEqual(PDFArray.of([50, 50, 0, 50, 50, 40]));
      expect(dict.get('Extend')).toEqual(PDFArray.of([true, false]));
    });

    it('registers an ICC-based color space and references it', () => {
      const icc = ICCColorSpace.of({ data: new Uint8Array([1, 2, 3]), numComponents: 3 });
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [
          stop(0, { colorSpace: icc, components: [1, 0, 0] }),
          stop(1, { colorSpace: icc, components: [0, 0, 1] }),
        ],
      });

      const ref = shading.register(context);

      const dict = context.getObject(ref) as PDFDict;
      const csRef = dict.get('ColorSpace') as PDFRef;
      expect(csRef).toBeInstanceOf(PDFRef);
      const csArray = context.getObject(csRef) as PDFArray;
      expect(csArray.at(0)).toEqual(PDFName.of('ICCBased'));
    });
  });
});

function stop(offset: number, color: Color) {
  return { offset, color };
}

function axialRedBlue(): PDFShading {
  return PDFShading.axial({
    coords: [0, 0, 100, 100],
    stops: [stop(0, red), stop(1, blue)],
  });
}
