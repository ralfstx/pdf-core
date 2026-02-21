import { describe, expect, it } from 'vitest';

import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { MockFont } from '../test-utils.ts';
import { PDFContext } from './pdf-context.ts';

describe('PDFContext', () => {
  it('is initially empty', () => {
    const context = new PDFContext();

    expect(context.size).toBe(0);
    expect(Array.from(context.objects())).toEqual([]);
  });

  describe('addObject', () => {
    it('stores objects and assigns refs', () => {
      const context = new PDFContext();

      context.addObject(PDFString.of('foo'));
      context.addObject(PDFString.of('bar'));

      expect(context.size).toBe(2);
      expect(Array.from(context.objects())).toEqual([
        [PDFRef.of(1), PDFString.of('foo')],
        [PDFRef.of(2), PDFString.of('bar')],
      ]);
    });

    it('returns a PDFRef with correct object number', () => {
      const context = new PDFContext();

      const ref1 = context.addObject(PDFString.of('foo'));
      const ref2 = context.addObject(PDFString.of('bar'));

      expect(ref1).toEqual(PDFRef.of(1));
      expect(ref2).toEqual(PDFRef.of(2));
    });
  });

  describe('getObject', () => {
    it('returns the object for a given ref', () => {
      const context = new PDFContext();
      const ref1 = context.addObject(PDFString.of('foo'));
      const ref2 = context.addObject(PDFString.of('bar'));

      expect(context.getObject(ref1)).toEqual(PDFString.of('foo'));
      expect(context.getObject(ref2)).toEqual(PDFString.of('bar'));
    });

    it('returns undefined for non-existent ref', () => {
      const context = new PDFContext();
      const ref = PDFRef.of(999);

      expect(context.getObject(ref)).toBeUndefined();
    });
  });

  describe('objects iterator', () => {
    it('iterates over all objects in the context', () => {
      const context = new PDFContext();
      const ref1 = context.addObject(PDFString.of('foo'));
      const ref2 = context.addObject(PDFString.of('bar'));

      const objects = Array.from(context.objects());

      expect(objects).toEqual([
        [ref1, PDFString.of('foo')],
        [ref2, PDFString.of('bar')],
      ]);
    });
  });

  describe('size', () => {
    it('returns the number of objects in the context', () => {
      const context = new PDFContext();
      expect(context.size).toBe(0);

      context.addObject(PDFString.of('foo'));
      expect(context.size).toBe(1);

      context.addObject(PDFString.of('bar'));
      expect(context.size).toBe(2);
    });
  });

  describe('registerResource', () => {
    it('calls register and returns the ref', () => {
      const context = new PDFContext();
      const font = new MockFont('f1');
      font.register.mockReturnValue(PDFRef.of(23));

      const ref = context.registerResource(font);

      expect(font.register).toHaveBeenCalledWith(context);
      expect(ref).toEqual(PDFRef.of(23));
    });

    it('returns cached ref on subsequent calls with same key', () => {
      const context = new PDFContext();
      const font = new MockFont('f1');
      font.register.mockReturnValue(PDFRef.of(23));

      const ref1 = context.registerResource(font);
      const ref2 = context.registerResource(font);

      expect(font.register).toHaveBeenCalledTimes(1);
      expect(ref1).toEqual(ref2);
    });

    it('registers different resources separately', () => {
      const context = new PDFContext();
      const font1 = new MockFont('f1');
      font1.register.mockReturnValue(PDFRef.of(23));
      const font2 = new MockFont('f2');
      font2.register.mockReturnValue(PDFRef.of(42));

      const ref1 = context.registerResource(font1);
      const ref2 = context.registerResource(font2);

      expect(font1.register).toHaveBeenCalledTimes(1);
      expect(font2.register).toHaveBeenCalledTimes(1);
      expect(ref1).not.toEqual(ref2);
    });
  });
});
