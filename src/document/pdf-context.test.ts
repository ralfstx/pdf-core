import { describe, expect, it } from 'vitest';

import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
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
});
