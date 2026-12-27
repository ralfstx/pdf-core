import { beforeEach, describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFStandardFont } from '../font/pdf-standard-font.ts';
import { ContentStream, LineCapStyle, LineJoinStyle, TextRenderingMode } from './content-stream.ts';
import type { ExtGState } from './ext-gstate.ts';
import type { ICCColorSpace } from './icc-color-space.ts';
import { PDFFormXObject } from './pdf-form-xobject.ts';
import type { PDFImage } from './pdf-image.ts';
import { PDFShading } from './pdf-shading.ts';
import { PDFShadingPattern } from './pdf-shading-pattern.ts';

describe('ContentStream', () => {
  let c: ContentStream;

  beforeEach(() => {
    c = new ContentStream();
  });

  describe('graphics state', () => {
    it('saveGraphicsState creates q operator', () => {
      c.saveGraphicsState();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('q');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('restoreGraphicsState creates Q operator', () => {
      c.saveGraphicsState();
      c.restoreGraphicsState();

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[1].operator).toBe('Q');
      expect(c.instructions[1].operands).toEqual([]);
    });

    it('restoreGraphicsState throws without matching save', () => {
      expect(() => c.restoreGraphicsState()).toThrow('restoreGraphicsState(): no matching saveGraphicsState()');
    });

    it('applyTransformMatrix creates cm operator with matrix values', () => {
      c.applyTransformMatrix(1, 2, 3, 4, 5, 6);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('cm');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(1),
        PDFNumber.of(2),
        PDFNumber.of(3),
        PDFNumber.of(4),
        PDFNumber.of(5),
        PDFNumber.of(6),
      ]);
    });
  });

  describe('transformation shorthands', () => {
    it('translate creates cm operator for translation', () => {
      c.translate(10, 20);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('cm');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(1),
        PDFNumber.of(0),
        PDFNumber.of(0),
        PDFNumber.of(1),
        PDFNumber.of(10),
        PDFNumber.of(20),
      ]);
    });

    it('scale creates cm operator for scaling', () => {
      c.scale(2, 3);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('cm');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(2),
        PDFNumber.of(0),
        PDFNumber.of(0),
        PDFNumber.of(3),
        PDFNumber.of(0),
        PDFNumber.of(0),
      ]);
    });

    it('rotate creates cm operator for rotation', () => {
      c.rotate(90);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('cm');
      expect(c.instructions[0].operands.length).toBe(6);
      // cos(90°) ≈ 0, sin(90°) = 1
      expect((c.instructions[0].operands[0] as PDFNumber).number).toBeCloseTo(0);
      expect((c.instructions[0].operands[1] as PDFNumber).number).toBeCloseTo(1);
      expect((c.instructions[0].operands[2] as PDFNumber).number).toBeCloseTo(-1);
      expect((c.instructions[0].operands[3] as PDFNumber).number).toBeCloseTo(0);
    });

    it('skew creates cm operator for skewing', () => {
      c.skew(45, 30);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('cm');
      expect(c.instructions[0].operands.length).toBe(6);
      // tan(45°) = 1, tan(30°) ≈ 0.577
      expect((c.instructions[0].operands[0] as PDFNumber).number).toBe(1);
      expect((c.instructions[0].operands[1] as PDFNumber).number).toBeCloseTo(Math.tan((30 * Math.PI) / 180));
      expect((c.instructions[0].operands[2] as PDFNumber).number).toBeCloseTo(1);
      expect((c.instructions[0].operands[3] as PDFNumber).number).toBe(1);
    });
  });

  describe('line and stroke parameters', () => {
    it('setLineWidth creates w operator', () => {
      c.setLineWidth(2.5);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('w');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(2.5)]);
    });

    it('setLineCap creates J operator', () => {
      c.setLineCap(LineCapStyle.Round);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('J');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(1)]);
    });

    it('setLineJoin creates j operator', () => {
      c.setLineJoin(LineJoinStyle.Bevel);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('j');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(2)]);
    });

    it('setMiterLimit creates M operator', () => {
      c.setMiterLimit(10);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('M');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(10)]);
    });

    it('setDashPattern creates d operator', () => {
      c.setDashPattern([3, 2], 0);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('d');
      expect(c.instructions[0].operands.length).toBe(2);
      expect(c.instructions[0].operands[0]).toBeInstanceOf(PDFArray);
      expect(c.instructions[0].operands[1]).toEqual(PDFNumber.of(0));
    });

    it('setDashPattern throws on negative lengths', () => {
      expect(() => c.setDashPattern([-1, 2], 0)).toThrow(new TypeError('Dash pattern lengths must be non-negative'));
    });

    it('setDashPattern throws when all lengths are zero', () => {
      expect(() => c.setDashPattern([0, 0], 0)).toThrow(new TypeError('All dash lengths are zero'));
    });

    it('setGraphicsState creates gs operator with graphics state', () => {
      const fakeGState = { key: 'test' } as ExtGState;

      c.setGraphicsState(fakeGState);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('gs');
      expect(c.instructions[0].operands).toEqual([fakeGState]);
    });
  });

  describe('color', () => {
    it('setStrokeColorRGB creates RG operator', () => {
      c.setStrokeRGB(0.1, 0.2, 0.3);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('RG');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setStrokeColorRGB throws on invalid input', () => {
      expect(() => c.setStrokeRGB(1.5, 0, 0)).toThrow(new TypeError('Color component 1 must be in the range [0, 1]'));
    });

    it('setFillColorRGB creates rg operator', () => {
      c.setFillRGB(0.1, 0.2, 0.3);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('rg');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setFillColorRGB throws on invalid input', () => {
      expect(() => c.setFillRGB(0, -0.1, 0)).toThrow(new TypeError('Color component 2 must be in the range [0, 1]'));
    });

    it('setStrokeGray creates G operator', () => {
      c.setStrokeGray(0.5);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('G');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.5)]);
    });

    it('setFillGray throws on invalid input', () => {
      expect(() => c.setFillGray(1.1)).toThrow(new TypeError('Color component 1 must be in the range [0, 1]'));
    });

    it('setFillGray creates g operator', () => {
      c.setFillGray(0.5);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('g');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.5)]);
    });

    it('setStrokeGray throws on invalid input', () => {
      expect(() => c.setStrokeGray(-0.2)).toThrow(new TypeError('Color component 1 must be in the range [0, 1]'));
    });

    it('setStrokeCMYK creates K operator', () => {
      c.setStrokeCMYK(0.1, 0.2, 0.3, 0.4);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('K');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(0.1),
        PDFNumber.of(0.2),
        PDFNumber.of(0.3),
        PDFNumber.of(0.4),
      ]);
    });

    it('setStrokeCMYK throws on invalid input', () => {
      expect(() => c.setStrokeCMYK(0, 0, 0, 1.5)).toThrow(
        new TypeError('Color component 4 must be in the range [0, 1]'),
      );
    });

    it('setFillCMYK creates k operator', () => {
      c.setFillCMYK(0.1, 0.2, 0.3, 0.4);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('k');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(0.1),
        PDFNumber.of(0.2),
        PDFNumber.of(0.3),
        PDFNumber.of(0.4),
      ]);
    });

    it('setFillCMYK throws on invalid input', () => {
      expect(() => c.setFillCMYK(0, 0, 0, -0.1)).toThrow(
        new TypeError('Color component 4 must be in the range [0, 1]'),
      );
    });

    it('setStrokeColor with ICC creates CS and SC operators', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[0].operator).toBe('CS');
      expect(c.instructions[0].operands).toEqual([fakeICC]);
      expect(c.instructions[1].operator).toBe('SC');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setStrokeColor with DeviceRGB creates RG operator', () => {
      c.setStrokeColor({ colorSpace: 'DeviceRGB', components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('RG');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setStrokeColor with DeviceGray creates G operator', () => {
      c.setStrokeColor({ colorSpace: 'DeviceGray', components: [0.5] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('G');
    });

    it('setStrokeColor with DeviceCMYK creates K operator', () => {
      c.setStrokeColor({ colorSpace: 'DeviceCMYK', components: [0.1, 0.2, 0.3, 0.4] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('K');
    });

    it('setStrokeColor throws on wrong component count', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      expect(() => c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2] })).toThrow(
        new TypeError('Expected 3 color components, got 2'),
      );
    });

    it('setStrokeColor throws on wrong component count for DeviceRGB', () => {
      expect(() => c.setStrokeColor({ colorSpace: 'DeviceRGB', components: [0.1, 0.2] })).toThrow(
        new TypeError('Expected 3 color components, got 2'),
      );
    });

    it('setStrokeColor throws on out-of-range component', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      expect(() => c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 1.5, 0.3] })).toThrow(
        new TypeError('Color component 2 must be in the range [0, 1]'),
      );
    });

    it('setFillColor with ICC creates cs and sc operators', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[0].operator).toBe('cs');
      expect(c.instructions[0].operands).toEqual([fakeICC]);
      expect(c.instructions[1].operator).toBe('sc');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setFillColor with DeviceRGB creates rg operator', () => {
      c.setFillColor({ colorSpace: 'DeviceRGB', components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('rg');
    });

    it('setFillColor with DeviceGray creates g operator', () => {
      c.setFillColor({ colorSpace: 'DeviceGray', components: [0.5] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('g');
    });

    it('setFillColor with DeviceCMYK creates k operator', () => {
      c.setFillColor({ colorSpace: 'DeviceCMYK', components: [0.1, 0.2, 0.3, 0.4] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('k');
    });

    it('setFillColor throws on wrong component count', () => {
      const fakeICC = { numComponents: 1, key: 'icc:test' } as ICCColorSpace;

      expect(() => c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2] })).toThrow(
        new TypeError('Expected 1 color component, got 2'),
      );
    });

    it('setFillColor throws on out-of-range component', () => {
      const fakeICC = { numComponents: 1, key: 'icc:test' } as ICCColorSpace;

      expect(() => c.setFillColor({ colorSpace: fakeICC, components: [-0.1] })).toThrow(
        new TypeError('Color component 1 must be in the range [0, 1]'),
      );
    });

    it('setStrokeColor skips CS when ICC color space unchanged', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setStrokeColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['CS', 'SC', 'SC']);
    });

    it('setStrokeColor skips CS for different instances with same key', () => {
      const icc1 = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;
      const icc2 = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: icc1, components: [0.1, 0.2, 0.3] });
      c.setStrokeColor({ colorSpace: icc2, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['CS', 'SC', 'SC']);
    });

    it('setStrokeColor emits CS when ICC color space changes', () => {
      const icc1 = { numComponents: 3, key: 'icc:test1' } as ICCColorSpace;
      const icc2 = { numComponents: 3, key: 'icc:test2' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: icc1, components: [0.1, 0.2, 0.3] });
      c.setStrokeColor({ colorSpace: icc2, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['CS', 'SC', 'CS', 'SC']);
    });

    it('setFillColor skips cs when ICC color space unchanged', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['cs', 'sc', 'sc']);
    });

    it('setFillColor emits cs when ICC color space changes', () => {
      const icc1 = { numComponents: 3, key: 'icc:test1' } as ICCColorSpace;
      const icc2 = { numComponents: 3, key: 'icc:test2' } as ICCColorSpace;

      c.setFillColor({ colorSpace: icc1, components: [0.1, 0.2, 0.3] });
      c.setFillColor({ colorSpace: icc2, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['cs', 'sc', 'cs', 'sc']);
    });

    it('restoreGraphicsState restores color space cache from before save', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.saveGraphicsState();
      c.restoreGraphicsState();
      c.setStrokeColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      // After restore, the color space matches pre-save state, so CS/cs are skipped
      expect(c.instructions.map((i) => i.operator)).toEqual(['CS', 'SC', 'cs', 'sc', 'q', 'Q', 'SC', 'sc']);
    });

    it('restoreGraphicsState restores undefined color space when saved without one', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.saveGraphicsState();
      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.restoreGraphicsState();
      c.setStrokeColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      // Saved state had no color space, so after restore CS/cs must be emitted
      expect(c.instructions.map((i) => i.operator)).toEqual(['q', 'CS', 'SC', 'cs', 'sc', 'Q', 'CS', 'SC', 'cs', 'sc']);
    });

    it('restoreGraphicsState handles nested saves correctly', () => {
      const icc1 = { numComponents: 3, key: 'icc:test1' } as ICCColorSpace;
      const icc2 = { numComponents: 3, key: 'icc:test2' } as ICCColorSpace;

      c.setFillColor({ colorSpace: icc1, components: [0.1, 0.2, 0.3] });
      c.saveGraphicsState();
      c.setFillColor({ colorSpace: icc2, components: [0.4, 0.5, 0.6] });
      c.saveGraphicsState();
      c.restoreGraphicsState();
      // After inner restore, icc2 is active
      c.setFillColor({ colorSpace: icc2, components: [0.7, 0.8, 0.9] });
      c.restoreGraphicsState();
      // After outer restore, icc1 is active
      c.setFillColor({ colorSpace: icc1, components: [0.1, 0.2, 0.3] });

      expect(c.instructions.map((i) => i.operator)).toEqual([
        'cs',
        'sc', // setFillColor(icc1)
        'q', // outer save (icc1)
        'cs',
        'sc', // setFillColor(icc2)
        'q', // inner save (icc2)
        'Q', // inner restore -> icc2
        'sc', // setFillColor(icc2) - cs skipped, matches restored state
        'Q', // outer restore -> icc1
        'sc', // setFillColor(icc1) - cs skipped, matches restored state
      ]);
    });

    it('Device color operators invalidate ICC color space cache', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setStrokeRGB(1, 0, 0);
      c.setFillRGB(1, 0, 0);
      c.setStrokeColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual([
        'CS',
        'SC',
        'cs',
        'sc',
        'RG',
        'rg',
        'CS',
        'SC',
        'cs',
        'sc',
      ]);
    });

    it('setStrokeColor with Device invalidates ICC color space cache', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setStrokeColor({ colorSpace: 'DeviceRGB', components: [1, 0, 0] });
      c.setStrokeColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['CS', 'SC', 'RG', 'CS', 'SC']);
    });

    it('setStrokeColor accepts a DeviceGray Color object', () => {
      c.setStrokeColor({ colorSpace: 'DeviceGray', components: [0.5] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('G');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.5)]);
    });

    it('setStrokeColor accepts a DeviceRGB Color object', () => {
      c.setStrokeColor({ colorSpace: 'DeviceRGB', components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('RG');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setStrokeColor accepts a DeviceCMYK Color object', () => {
      c.setStrokeColor({ colorSpace: 'DeviceCMYK', components: [0.1, 0.2, 0.3, 0.4] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('K');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(0.1),
        PDFNumber.of(0.2),
        PDFNumber.of(0.3),
        PDFNumber.of(0.4),
      ]);
    });

    it('setStrokeColor accepts an ICC Color object', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setStrokeColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[0].operator).toBe('CS');
      expect(c.instructions[1].operator).toBe('SC');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setFillColor accepts a DeviceGray Color object', () => {
      c.setFillColor({ colorSpace: 'DeviceGray', components: [0.5] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('g');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.5)]);
    });

    it('setFillColor accepts a DeviceRGB Color object', () => {
      c.setFillColor({ colorSpace: 'DeviceRGB', components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('rg');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('setFillColor accepts a DeviceCMYK Color object', () => {
      c.setFillColor({ colorSpace: 'DeviceCMYK', components: [0.1, 0.2, 0.3, 0.4] });

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('k');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(0.1),
        PDFNumber.of(0.2),
        PDFNumber.of(0.3),
        PDFNumber.of(0.4),
      ]);
    });

    it('setFillColor accepts an ICC Color object', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[0].operator).toBe('cs');
      expect(c.instructions[1].operator).toBe('sc');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(0.1), PDFNumber.of(0.2), PDFNumber.of(0.3)]);
    });

    it('Color object validates components', () => {
      expect(() => c.setStrokeColor({ colorSpace: 'DeviceRGB', components: [1.5, 0, 0] })).toThrow(
        new TypeError('Color component 1 must be in the range [0, 1]'),
      );
      expect(() => c.setFillColor({ colorSpace: 'DeviceRGB', components: [1.5, 0, 0] })).toThrow(
        new TypeError('Color component 1 must be in the range [0, 1]'),
      );
    });

    it('ICC Color object respects color space caching', () => {
      const fakeICC = { numComponents: 3, key: 'icc:test' } as ICCColorSpace;

      c.setFillColor({ colorSpace: fakeICC, components: [0.1, 0.2, 0.3] });
      c.setFillColor({ colorSpace: fakeICC, components: [0.4, 0.5, 0.6] });

      expect(c.instructions.map((i) => i.operator)).toEqual(['cs', 'sc', 'sc']);
    });
  });

  describe('patterns', () => {
    const pattern = () =>
      new PDFShadingPattern({
        shading: PDFShading.axial({
          coords: [0, 0, 100, 100],
          stops: [
            { offset: 0, color: { colorSpace: 'DeviceRGB', components: [1, 0, 0] } },
            { offset: 1, color: { colorSpace: 'DeviceRGB', components: [0, 0, 1] } },
          ],
        }),
      });

    it('setFillPattern creates cs and scn operators', () => {
      const p = pattern();

      c.setFillPattern(p);

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[0].operator).toBe('cs');
      expect(c.instructions[0].operands).toEqual([PDFName.of('Pattern')]);
      expect(c.instructions[1].operator).toBe('scn');
      expect(c.instructions[1].operands).toEqual([p]);
    });

    it('setStrokePattern creates CS and SCN operators', () => {
      const p = pattern();

      c.setStrokePattern(p);

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[0].operator).toBe('CS');
      expect(c.instructions[0].operands).toEqual([PDFName.of('Pattern')]);
      expect(c.instructions[1].operator).toBe('SCN');
      expect(c.instructions[1].operands).toEqual([p]);
    });

    it('setFillPattern skips cs when pattern color space unchanged', () => {
      c.setFillPattern(pattern());
      c.setFillPattern(pattern());

      expect(c.instructions.length).toBe(3);
      expect(c.instructions[0].operator).toBe('cs');
      expect(c.instructions[1].operator).toBe('scn');
      expect(c.instructions[2].operator).toBe('scn');
    });

    it('setFillPattern tracks fill and stroke color spaces separately', () => {
      c.setFillPattern(pattern());
      c.setStrokePattern(pattern());

      expect(c.instructions.map((i) => i.operator)).toEqual(['cs', 'scn', 'CS', 'SCN']);
    });

    it('setFillPattern re-emits cs after a device fill color', () => {
      c.setFillPattern(pattern());
      c.setFillRGB(0.1, 0.2, 0.3);
      c.setFillPattern(pattern());

      expect(c.instructions.map((i) => i.operator)).toEqual(['cs', 'scn', 'rg', 'cs', 'scn']);
    });

    it('setFillPattern respects the graphics state stack', () => {
      c.setFillPattern(pattern());
      c.saveGraphicsState();
      c.setFillRGB(0.1, 0.2, 0.3);
      c.restoreGraphicsState();
      c.setFillPattern(pattern());

      expect(c.instructions.map((i) => i.operator)).toEqual(['cs', 'scn', 'q', 'rg', 'Q', 'scn']);
    });
  });

  describe('path construction', () => {
    it('moveTo creates m operator', () => {
      c.moveTo(10, 20);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('m');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(10), PDFNumber.of(20)]);
    });

    it('lineTo creates l operator', () => {
      c.lineTo(30, 40);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('l');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(30), PDFNumber.of(40)]);
    });

    it('curveTo creates c operator', () => {
      c.curveTo(1, 2, 3, 4, 5, 6);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('c');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(1),
        PDFNumber.of(2),
        PDFNumber.of(3),
        PDFNumber.of(4),
        PDFNumber.of(5),
        PDFNumber.of(6),
      ]);
    });

    it('smoothCurveToFinal creates v operator', () => {
      c.smoothCurveToFinal(1, 2, 3, 4);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('v');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(1), PDFNumber.of(2), PDFNumber.of(3), PDFNumber.of(4)]);
    });

    it('smoothCurveToInitial creates y operator', () => {
      c.smoothCurveToInitial(1, 2, 3, 4);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('y');
      expect(c.instructions[0].operands).toEqual([PDFNumber.of(1), PDFNumber.of(2), PDFNumber.of(3), PDFNumber.of(4)]);
    });

    it('closePath creates h operator', () => {
      c.closePath();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('h');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('rect creates re operator', () => {
      c.rect(10, 20, 100, 50);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('re');
      expect(c.instructions[0].operands).toEqual([
        PDFNumber.of(10),
        PDFNumber.of(20),
        PDFNumber.of(100),
        PDFNumber.of(50),
      ]);
    });
  });

  describe('path painting', () => {
    it('stroke creates S operator', () => {
      c.stroke();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('S');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('closeAndStroke creates s operator', () => {
      c.closeAndStroke();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('s');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('fill creates f operator', () => {
      c.fill();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('f');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('fillEvenOdd creates f* operator', () => {
      c.fillEvenOdd();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('f*');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('fillAndStroke creates B operator', () => {
      c.fillAndStroke();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('B');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('fillAndStrokeEvenOdd creates B* operator', () => {
      c.fillAndStrokeEvenOdd();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('B*');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('endPath creates n operator', () => {
      c.endPath();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('n');
      expect(c.instructions[0].operands).toEqual([]);
    });
  });

  describe('clipping paths', () => {
    it('clip creates W operator', () => {
      c.clip();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('W');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('clipEvenOdd creates W* operator', () => {
      c.clipEvenOdd();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('W*');
      expect(c.instructions[0].operands).toEqual([]);
    });
  });

  describe('shadings', () => {
    it('paintShading creates sh operator with shading', () => {
      const shading = PDFShading.axial({
        coords: [0, 0, 100, 100],
        stops: [
          { offset: 0, color: { colorSpace: 'DeviceRGB', components: [1, 0, 0] } },
          { offset: 1, color: { colorSpace: 'DeviceRGB', components: [0, 0, 1] } },
        ],
      });

      c.paintShading(shading);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('sh');
      expect(c.instructions[0].operands).toEqual([shading]);
    });
  });

  describe('text objects', () => {
    it('beginText creates BT operator', () => {
      c.beginText();

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('BT');
      expect(c.instructions[0].operands).toEqual([]);
    });

    it('beginText throws when already in text object', () => {
      c.beginText();
      expect(() => c.beginText()).toThrow('beginText(): text objects cannot be nested');
    });

    it('endText creates ET operator', () => {
      c.beginText();
      c.endText();

      expect(c.instructions.length).toBe(2);
      expect(c.instructions[1].operator).toBe('ET');
      expect(c.instructions[1].operands).toEqual([]);
    });

    it('endText clears the current font', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);
      c.endText();

      c.beginText();
      expect(() => c.showText('Hello')).toThrow('showText() requires a font to be set');
    });

    it('endText throws without matching beginText', () => {
      expect(() => c.endText()).toThrow('endText(): no matching beginText()');
    });

    it('endText throws when graphics state is not balanced within text object', () => {
      c.beginText();
      c.saveGraphicsState();

      expect(() => c.endText()).toThrow('graphics state is not balanced within the text object');
    });

    it('restoreGraphicsState throws when restoring state saved before beginText', () => {
      c.saveGraphicsState();
      c.beginText();

      expect(() => c.restoreGraphicsState()).toThrow(
        'cannot restore graphics state saved before beginText() inside a text object',
      );
    });

    it('allows save/restore within a text object', () => {
      c.beginText();
      c.saveGraphicsState();
      c.restoreGraphicsState();
      c.endText();

      expect(c.instructions.map((i) => i.operator)).toEqual(['BT', 'q', 'Q', 'ET']);
    });
  });

  describe('text state', () => {
    it('setCharacterSpacing creates Tc operator', () => {
      c.beginText();
      c.setCharacterSpacing(1.5);

      expect(c.instructions[1].operator).toBe('Tc');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(1.5)]);
    });

    it('setCharacterSpacing throws outside text object', () => {
      expect(() => c.setCharacterSpacing(1.5)).toThrow('requires an active text object');
    });

    it('setWordSpacing creates Tw operator', () => {
      c.beginText();
      c.setWordSpacing(2);

      expect(c.instructions[1].operator).toBe('Tw');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(2)]);
    });

    it('setHorizontalScaling creates Tz operator', () => {
      c.beginText();
      c.setHorizontalScaling(150);

      expect(c.instructions[1].operator).toBe('Tz');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(150)]);
    });

    it('setTextLeading creates TL operator', () => {
      c.beginText();
      c.setTextLeading(14);

      expect(c.instructions[1].operator).toBe('TL');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(14)]);
    });

    it('setFontAndSize creates Tf operator with font', () => {
      const font = new PDFStandardFont('Helvetica');
      c.beginText();
      c.setFontAndSize(font, 12);

      expect(c.instructions[1].operator).toBe('Tf');
      expect(c.instructions[1].operands.length).toBe(2);
      expect(c.instructions[1].operands[0]).toBe(font);
      expect(c.instructions[1].operands[1]).toEqual(PDFNumber.of(12));
    });

    it('setTextRenderingMode creates Tr operator', () => {
      c.beginText();
      c.setTextRenderingMode(TextRenderingMode.Stroke);

      expect(c.instructions[1].operator).toBe('Tr');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(1)]);
    });

    it('setTextRise creates Ts operator', () => {
      c.beginText();
      c.setTextRise(5);

      expect(c.instructions[1].operator).toBe('Ts');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(5)]);
    });
  });

  describe('text positioning', () => {
    it('moveTextPosition creates Td operator', () => {
      c.beginText();
      c.moveTextPosition(100, 200);

      expect(c.instructions[1].operator).toBe('Td');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(100), PDFNumber.of(200)]);
    });

    it('moveTextPosition throws outside text object', () => {
      expect(() => c.moveTextPosition(100, 200)).toThrow('requires an active text object');
    });

    it('moveTextPositionAndSetLeading creates TD operator', () => {
      c.beginText();
      c.moveTextPositionAndSetLeading(0, -14);

      expect(c.instructions[1].operator).toBe('TD');
      expect(c.instructions[1].operands).toEqual([PDFNumber.of(0), PDFNumber.of(-14)]);
    });

    it('setTextMatrix creates Tm operator', () => {
      c.beginText();
      c.setTextMatrix(1, 0, 0, 1, 100, 700);

      expect(c.instructions[1].operator).toBe('Tm');
      expect(c.instructions[1].operands).toEqual([
        PDFNumber.of(1),
        PDFNumber.of(0),
        PDFNumber.of(0),
        PDFNumber.of(1),
        PDFNumber.of(100),
        PDFNumber.of(700),
      ]);
    });

    it('nextLine creates T* operator', () => {
      c.beginText();
      c.nextLine();

      expect(c.instructions[1].operator).toBe('T*');
      expect(c.instructions[1].operands).toEqual([]);
    });
  });

  describe('text showing', () => {
    it('showText creates Tj operator from string', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showText('Hello');

      expect(c.instructions[2].operator).toBe('Tj');
      expect(c.instructions[2].operands.length).toBe(1);
      expect(c.instructions[2].operands[0]).toBeInstanceOf(PDFString);
    });

    it('showText encodes strings for standard fonts', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showText('ä€Ł');

      expect(c.instructions[2].operands).toEqual([PDFString.of('\xe4\x80?')]);
    });

    it('showText creates Tj operator from PDFString', () => {
      const pdfString = PDFString.of('Hello');
      c.beginText();

      c.showText(pdfString);

      expect(c.instructions[1].operator).toBe('Tj');
      expect(c.instructions[1].operands).toEqual([pdfString]);
    });

    it('showText throws outside text object', () => {
      expect(() => c.showText('Hello')).toThrow('requires an active text object');
    });

    it('showText throws when no font is set', () => {
      c.beginText();
      expect(() => c.showText('Hello')).toThrow('showText() requires a font to be set');
    });

    it('showPositionedText creates TJ operator with glyph array', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600 },
        { glyphId: 66, codePoints: [66], advance: 600, advanceAdjust: -50 },
        { glyphId: 67, codePoints: [67], advance: 600 },
      ]);

      expect(c.instructions[2].operator).toBe('TJ');
      expect(c.instructions[2].operands.length).toBe(1);
      expect(c.instructions[2].operands[0]).toBeInstanceOf(PDFArray);
    });

    it('showPositionedText encodes single byte for standard fonts', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showPositionedText([{ glyphId: 65, codePoints: [65], advance: 600 }]);

      const array = c.instructions[2].operands[0] as PDFArray;
      expect(array.size()).toBe(1);
      const str = array.at(0) as PDFString;
      expect(str.string).toBe('\x41');
    });

    it('showPositionedText includes advance adjustments', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600, advanceAdjust: -100 },
        { glyphId: 66, codePoints: [66], advance: 600 },
      ]);

      const array = c.instructions[2].operands[0] as PDFArray;
      expect(array.size()).toBe(3);
      expect(array.at(0)).toBeInstanceOf(PDFString);
      expect((array.at(1) as PDFNumber).number).toBe(100); // negated
      expect(array.at(2)).toBeInstanceOf(PDFString);
    });

    it('showPositionedText applies xOffset as pre-shift and compensates after', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600, xOffset: 80 },
        { glyphId: 66, codePoints: [66], advance: 600 },
      ]);

      const array = c.instructions[2].operands[0] as PDFArray;
      // [-80 (A) 80 (B)]
      expect(array.size()).toBe(4);
      expect((array.at(0) as PDFNumber).number).toBe(-80); // pre-shift right
      expect(array.at(1)).toBeInstanceOf(PDFString);
      expect((array.at(2) as PDFNumber).number).toBe(80); // undo shift
      expect(array.at(3)).toBeInstanceOf(PDFString);
    });

    it('showPositionedText combines xOffset and advanceAdjust', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600, xOffset: 80, advanceAdjust: -50 },
        { glyphId: 66, codePoints: [66], advance: 600 },
      ]);

      const array = c.instructions[2].operands[0] as PDFArray;
      // [-80 (A) 130 (B)] — post-adjust = xOffset - advanceAdjust = 80 - (-50) = 130
      expect(array.size()).toBe(4);
      expect((array.at(0) as PDFNumber).number).toBe(-80); // pre-shift right
      expect(array.at(1)).toBeInstanceOf(PDFString);
      expect((array.at(2) as PDFNumber).number).toBe(130); // undo shift + kerning
      expect(array.at(3)).toBeInstanceOf(PDFString);
    });

    it('showPositionedText throws when no font is set', () => {
      c.beginText();
      expect(() => c.showPositionedText([])).toThrow('showPositionedText() requires a font to be set');
    });

    it('showPositionedText applies yOffset as text rise', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 20);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600 },
        { glyphId: 66, codePoints: [66], advance: 600, yOffset: 200 },
        { glyphId: 67, codePoints: [67], advance: 600 },
      ]);

      // Instructions: Tf, TJ(A), Ts(4), TJ(B), Ts(0), TJ(C)
      // yOffset 200 at fontSize 20 → rise = 200 * 20 / 1000 = 4
      const ops = c.instructions.slice(2).map((i) => i.operator);
      expect(ops).toEqual(['TJ', 'Ts', 'TJ', 'Ts', 'TJ']);

      // First TJ: glyph A
      const array1 = c.instructions[2].operands[0] as PDFArray;
      expect((array1.at(0) as PDFString).string).toBe('\x41');

      // Ts 4 (rise for yOffset 200 at font size 20)
      expect((c.instructions[3].operands[0] as PDFNumber).number).toBe(4);

      // Second TJ: glyph B
      const array2 = c.instructions[4].operands[0] as PDFArray;
      expect((array2.at(0) as PDFString).string).toBe('\x42');

      // Ts 0 (reset rise for glyph C)
      expect((c.instructions[5].operands[0] as PDFNumber).number).toBe(0);

      // Third TJ: glyph C
      const array3 = c.instructions[6].operands[0] as PDFArray;
      expect((array3.at(0) as PDFString).string).toBe('\x43');
    });

    it('showPositionedText does not emit Ts when no yOffset present', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 12);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600 },
        { glyphId: 66, codePoints: [66], advance: 600 },
      ]);

      const ops = c.instructions.slice(2).map((i) => i.operator);
      expect(ops).toEqual(['TJ']);
    });

    it('showPositionedText combines yOffset with xOffset', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 10);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600, xOffset: 80, yOffset: 500 },
        { glyphId: 66, codePoints: [66], advance: 600 },
      ]);

      // yOffset 500 at fontSize 10 → rise = 500 * 10 / 1000 = 5
      const ops = c.instructions.slice(2).map((i) => i.operator);
      expect(ops).toEqual(['Ts', 'TJ', 'Ts', 'TJ']);

      // Ts 5
      expect((c.instructions[2].operands[0] as PDFNumber).number).toBe(5);

      // TJ with xOffset
      const array1 = c.instructions[3].operands[0] as PDFArray;
      expect((array1.at(0) as PDFNumber).number).toBe(-80); // pre-shift
      expect(array1.at(1)).toBeInstanceOf(PDFString);
      expect((array1.at(2) as PDFNumber).number).toBe(80); // undo shift

      // Ts 0 (reset for glyph B)
      expect((c.instructions[4].operands[0] as PDFNumber).number).toBe(0);
    });

    it('showPositionedText resets text rise when last glyph has yOffset', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 10);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600 },
        { glyphId: 66, codePoints: [66], advance: 600, yOffset: 300 },
      ]);

      // yOffset 300 at fontSize 10 → rise = 300 * 10 / 1000 = 3
      const ops = c.instructions.slice(2).map((i) => i.operator);
      expect(ops).toEqual(['TJ', 'Ts', 'TJ', 'Ts']);

      // Final Ts 0 resets rise
      expect((c.instructions[5].operands[0] as PDFNumber).number).toBe(0);
    });

    it('showPositionedText batches consecutive glyphs with same yOffset', () => {
      c.beginText();
      c.setFontAndSize(new PDFStandardFont('Helvetica'), 10);

      c.showPositionedText([
        { glyphId: 65, codePoints: [65], advance: 600, yOffset: 200 },
        { glyphId: 66, codePoints: [66], advance: 600, yOffset: 200 },
        { glyphId: 67, codePoints: [67], advance: 600 },
      ]);

      // Only one Ts before the pair, then Ts 0 before C
      const ops = c.instructions.slice(2).map((i) => i.operator);
      expect(ops).toEqual(['Ts', 'TJ', 'Ts', 'TJ']);

      // First TJ contains both A and B
      const array1 = c.instructions[3].operands[0] as PDFArray;
      expect(array1.size()).toBe(1); // single string with both glyphs
      expect((array1.at(0) as PDFString).string).toBe('\x41\x42');
    });
  });

  describe('images', () => {
    it('drawImage creates Do operator with image', () => {
      const fakeImage = { key: 'test-image' } as PDFImage;

      c.drawImage(fakeImage);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('Do');
      expect(c.instructions[0].operands).toEqual([fakeImage]);
    });

    it('drawXObject creates Do operator with form XObject', () => {
      const form = new PDFFormXObject({ bbox: [0, 0, 100, 100], contentStream: new ContentStream() });

      c.drawXObject(form);

      expect(c.instructions.length).toBe(1);
      expect(c.instructions[0].operator).toBe('Do');
      expect(c.instructions[0].operands).toEqual([form]);
    });

    it('drawImageAt creates instruction sequence for positioned image', () => {
      const fakeImage = { key: 'test-image' } as PDFImage;

      c.drawImageAt(fakeImage, 100, 200, 150, 100);

      expect(c.instructions).toHaveLength(4);
      expect(c.instructions[0].operator).toBe('q'); // saveGraphicsState
      expect(c.instructions[1].operator).toBe('cm'); // applyTransformMatrix
      expect(c.instructions[1].operands).toEqual([
        PDFNumber.of(150), // width
        PDFNumber.of(0),
        PDFNumber.of(0),
        PDFNumber.of(100), // height
        PDFNumber.of(100), // x
        PDFNumber.of(200), // y
      ]);
      expect(c.instructions[2].operator).toBe('Do'); // drawImage
      expect(c.instructions[2].operands).toEqual([fakeImage]);
      expect(c.instructions[3].operator).toBe('Q'); // restoreGraphicsState
    });
  });

  describe('validate', () => {
    it('passes for a valid empty stream', () => {
      expect(() => c.validate()).not.toThrow();
    });

    it('passes for a valid balanced stream', () => {
      c.saveGraphicsState();
      c.beginText();
      c.endText();
      c.restoreGraphicsState();

      expect(() => c.validate()).not.toThrow();
    });

    it('throws on unterminated text object', () => {
      c.beginText();

      expect(() => c.validate()).toThrow('Unterminated text object: missing endText()');
    });

    it('throws on unclosed graphics state', () => {
      c.saveGraphicsState();

      expect(() => c.validate()).toThrow('Unbalanced graphics state: 1 unclosed saveGraphicsState() call(s)');
    });

    it('throws on multiple unclosed graphics states', () => {
      c.saveGraphicsState();
      c.saveGraphicsState();

      expect(() => c.validate()).toThrow('2 unclosed saveGraphicsState() call(s)');
    });
  });
});
