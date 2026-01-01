import { describe, expect, it } from 'vitest';

import { PDFBool } from './pdf-bool.ts';
import { PDFName } from './pdf-name.ts';
import { PDFNull } from './pdf-null.ts';
import { PDFNumber } from './pdf-number.ts';
import { PDFString } from './pdf-string.ts';
import { toPDFObject } from './utils.ts';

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

  it('converts null to PDFNull', () => {
    expect(toPDFObject(null)).toBeInstanceOf(PDFNull);
  });

  it('returns PDFObject', () => {
    const object = PDFString.of('Foo');

    expect(toPDFObject(object)).toBe(object);
  });
});
