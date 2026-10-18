import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { PDFStream } from '../core/pdf-stream.ts';
import { write } from '../core/test-utils.ts';
import type { Color } from './colors.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { PDFContext } from './pdf-context.ts';
import type { PDFFormXObject } from './pdf-form-xobject.ts';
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

    it('differs for different spread methods and bboxes', () => {
      const bbox = [0, 0, 100, 100] as const;
      const stops = [stop(0, red), stop(1, blue)];
      const pad = PDFShading.axial({ coords: [0, 0, 10, 0], stops, bbox });
      const repeat = PDFShading.axial({ coords: [0, 0, 10, 0], stops, bbox, spread: 'repeat' });
      const reflect = PDFShading.axial({ coords: [0, 0, 10, 0], stops, bbox, spread: 'reflect' });
      const noBBox = PDFShading.axial({ coords: [0, 0, 10, 0], stops });

      expect(new Set([pad.key, repeat.key, reflect.key, noBBox.key]).size).toBe(4);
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

    it('throws for an invalid bbox', () => {
      expect(() => PDFShading.axial({ coords: [0, 0, 100, 0], stops: [stop(0, red)], bbox: [100, 0, 0, 100] })).toThrow(
        new TypeError('Shading bbox must be given as [xMin, yMin, xMax, yMax]'),
      );
    });

    it('throws for a repeated gradient without bbox', () => {
      expect(() => PDFShading.axial({ coords: [0, 0, 100, 0], stops: [stop(0, red)], spread: 'repeat' })).toThrow(
        new TypeError("The spread method 'repeat' requires a bbox"),
      );
    });

    it('throws for a repeated gradient with extend', () => {
      expect(() =>
        PDFShading.axial({
          coords: [0, 0, 100, 0],
          stops: [stop(0, red)],
          spread: 'reflect',
          bbox: [0, 0, 100, 100],
          extend: [true, true],
        }),
      ).toThrow(new TypeError("The extend option is not supported with the spread method 'reflect'"));
    });

    it('throws for a repeated axial gradient with equal start and end points', () => {
      expect(() =>
        PDFShading.axial({ coords: [5, 5, 5, 5], stops: [stop(0, red)], spread: 'repeat', bbox: [0, 0, 10, 10] }),
      ).toThrow(new TypeError('A repeated axial gradient requires distinct start and end points'));
    });

    it('throws for a repeated radial gradient whose circles are not nested', () => {
      expect(() =>
        PDFShading.radial({
          coords: [0, 0, 10, 50, 0, 10],
          stops: [stop(0, red)],
          spread: 'repeat',
          bbox: [0, 0, 100, 100],
        }),
      ).toThrow(new TypeError('A repeated radial gradient requires one circle to lie inside the other'));
    });

    it('throws if the gradient would have to be repeated too often', () => {
      expect(() =>
        PDFShading.axial({ coords: [0, 0, 0.1, 0], stops: [stop(0, red)], spread: 'repeat', bbox: [0, 0, 1000, 10] }),
      ).toThrow(
        new TypeError('The gradient would have to be repeated 10000 times to cover the bbox, the maximum is 1000'),
      );
    });

    it('throws for stops with an opacity without bbox', () => {
      expect(() =>
        PDFShading.axial({ coords: [0, 0, 100, 0], stops: [{ offset: 0, color: red, opacity: 0.5 }] }),
      ).toThrow(new TypeError('Stops with an opacity require a bbox'));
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

    it('includes the bbox', () => {
      const shading = PDFShading.axial({ coords: [0, 0, 100, 0], stops: [stop(0, red)], bbox: [0, 0, 100, 50] });

      const dict = context.getObject(shading.register(context)) as PDFDict;

      expect(dict.get('BBox')).toEqual(PDFArray.of([0, 0, 100, 50]));
      expect(dict.get('Domain')).toBeUndefined();
    });

    it('repeats an axial gradient until it covers the bbox', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 0],
        stops: [stop(0, red), stop(1, blue)],
        spread: 'repeat',
        bbox: [-50, 0, 250, 10],
      });

      const dict = context.getObject(shading.register(context)) as PDFDict;

      // The domain [-0.5, 2.5] is shifted by an even number
      expect(dict.get('Domain')).toEqual(PDFArray.of([1.5, 4.5]));
      expect(dict.get('Coords')).toEqual(PDFArray.of([-50, 0, 250, 0]));
      const fn = dict.get('Function') as PDFDict;
      expect(fn.get('FunctionType')).toEqual(PDFNumber.of(3));
      expect(fn.get('Domain')).toEqual(PDFArray.of([1.5, 4.5]));
      expect(fn.get('Bounds')).toEqual(PDFArray.of([2, 3, 4]));
      expect(fn.get('Encode')).toEqual(PDFArray.of([0.5, 1, 0, 1, 0, 1, 0, 0.5]));
      const functions = fn.get('Functions') as PDFArray;
      expect(functions.size()).toBe(4);
      const stopsFunction = context.getObject(functions.at(0) as PDFRef) as PDFDict;
      expect(stopsFunction.get('FunctionType')).toEqual(PDFNumber.of(2));
    });

    it('repeats an axial gradient only across the bbox', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 1, 0],
        stops: [stop(0, red), stop(1, blue)],
        spread: 'repeat',
        bbox: [1100, 0, 1110, 10],
      });

      const dict = context.getObject(shading.register(context)) as PDFDict;

      expect(dict.get('Domain')).toEqual(PDFArray.of([0, 10]));
      expect(dict.get('Coords')).toEqual(PDFArray.of([1100, 0, 1110, 0]));
      const fn = dict.get('Function') as PDFDict;
      expect((fn.get('Functions') as PDFArray).size()).toBe(10);
    });

    it('keeps the domain small for parameters beyond the safe integer range', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 2 ** -30, 0],
        stops: [stop(0, red), stop(1, blue)],
        spread: 'repeat',
        bbox: [2 ** 24, 0, 2 ** 24 + 2 ** -22, 1],
      });

      const dict = context.getObject(shading.register(context)) as PDFDict;

      expect(dict.get('Domain')).toEqual(PDFArray.of([0, 256]));
    });

    it('mirrors every other repetition of a reflected gradient', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 0],
        stops: [stop(0, red), stop(1, blue)],
        spread: 'reflect',
        bbox: [-50, 0, 250, 10],
      });

      const dict = context.getObject(shading.register(context)) as PDFDict;

      const fn = dict.get('Function') as PDFDict;
      expect(fn.get('Encode')).toEqual(PDFArray.of([0.5, 0, 0, 1, 1, 0, 0, 0.5]));
    });

    it('repeats a radial gradient from radius zero until it covers the bbox', () => {
      const shading = PDFShading.radial({
        coords: [50, 50, 5, 50, 50, 15],
        stops: [stop(0, red), stop(1, blue)],
        spread: 'repeat',
        bbox: [0, 0, 100, 100],
      });

      const dict = context.getObject(shading.register(context)) as PDFDict;

      // The radius 5 + 10t is zero at t = -0.5 and reaches the corners
      // at a distance of 70.71 at t = 6.57, shifted by an even number
      expect(write(dict.get('Domain')!)).toBe('[1.5 8.5710678]');
      expect(write(dict.get('Coords')!)).toBe('[50 50 0 50 50 70.710678]');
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

  describe('opacityMask', () => {
    it('is undefined if all stops are opaque', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 0],
        stops: [{ offset: 0, color: red, opacity: 1 }, stop(1, blue)],
        bbox: [0, 0, 100, 10],
      });

      expect(shading.opacityMask).toBeUndefined();
    });

    it('creates a luminosity soft mask from the stop opacities', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 0],
        stops: [{ offset: 0, color: red, opacity: 0.25 }, stop(1, blue)],
        spread: 'reflect',
        bbox: [0, 0, 300, 10],
      });

      const softMask = shading.opacityMask?.options.softMask;

      expect(softMask).toMatchObject({ type: 'Luminosity' });
      const group = (softMask as { group: PDFFormXObject }).group;
      expect(group.group).toEqual({ colorSpace: 'DeviceGray' });
      const context = new PDFContext();
      const form = context.getObject(context.registerResource(group)) as PDFStream;
      const shadings = (form.dict.get('Resources') as PDFDict).get('Shading') as PDFDict;
      const maskShading = context.getObject(shadings.get('Sh1') as PDFRef) as PDFDict;
      expect(maskShading.get('ColorSpace')).toEqual(PDFName.of('DeviceGray'));
      expect(maskShading.get('BBox')).toEqual(PDFArray.of([0, 0, 300, 10]));
      expect(maskShading.get('Domain')).toEqual(PDFArray.of([0, 3]));
      const functions = (maskShading.get('Function') as PDFDict).get('Functions') as PDFArray;
      const stopsFunction = context.getObject(functions.at(0) as PDFRef) as PDFDict;
      expect(stopsFunction.get('C0')).toEqual(PDFArray.of([0.25]));
      expect(stopsFunction.get('C1')).toEqual(PDFArray.of([1]));
    });

    it('returns the same graphics state on each access', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 0],
        stops: [{ offset: 0, color: red, opacity: 0.5 }],
        bbox: [0, 0, 100, 10],
      });

      expect(shading.opacityMask).toBe(shading.opacityMask);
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
