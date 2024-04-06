import { PDFRef } from 'src/core/PDFRef.ts';
import { PDFString } from 'src/core/PDFString.ts';
import { describe, expect, it } from 'vitest';

import { PDFContext } from './PDFContext.ts';

describe('PDFContext', () => {
  it('is initially empty', () => {
    const context = new PDFContext();

    expect(context.size).toBe(0);
    expect(Array.from(context.objects())).toEqual([]);
  });

  it('stores objects and assigns refs', () => {
    const context = new PDFContext();

    context.addObject(PDFString.of('foo'));
    context.addObject(PDFString.of('bar'));

    expect(context.size).toBe(2);
    expect(Array.from(context.objects())).toEqual([
      [new PDFRef(1), PDFString.of('foo')],
      [new PDFRef(2), PDFString.of('bar')],
    ]);
  });
});
