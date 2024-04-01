import { toPDFObject } from 'src/core/utils.ts';
import { describe, expect, it } from 'vitest';

import { PDFBool } from './PDFBool.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFString } from './PDFString.ts';

describe('toPDFObject', () => {
  it('converts string to PDFName', () => {
    expect(toPDFObject('foo')).toEqual(PDFName.of('foo'));
  });

  it('converts number to PDFNumber', () => {
    expect(toPDFObject(23)).toEqual(PDFNumber.of(23));
  });

  it('converts boolean to PDFBool', () => {
    expect(toPDFObject(true)).toEqual(PDFBool.True);
  });

  it('returns PDFObject', () => {
    const object = PDFString.of('Foo');

    expect(toPDFObject(object)).toBe(object);
  });

  it('throws for other types', () => {
    expect(() => toPDFObject(new Date() as any)).toThrow(TypeError);
  });
});
