import { describe, expect, it } from 'vitest';

import { PDFDict } from './pdf-dict.ts';
import { PDFName } from './pdf-name.ts';
import { PDFNumber } from './pdf-number.ts';
import { PDFObjectStream } from './pdf-object-stream.ts';
import { PDFRef } from './pdf-ref.ts';
import { PDFString } from './pdf-string.ts';
import { write } from './test-utils.ts';

describe('PDFObjectStream', () => {
  it('stores object numbers', () => {
    const objStm = PDFObjectStream.of([
      { ref: PDFRef.of(5), object: PDFNumber.of(42) },
      { ref: PDFRef.of(7), object: PDFString.of('hello') },
    ]);

    expect(objStm.objectNumbers).toEqual([5, 7]);
  });

  it('throws for objects with non-zero generation', () => {
    expect(() => PDFObjectStream.of([{ ref: PDFRef.of(5, 1), object: PDFNumber.of(42) }])).toThrow(
      'Object streams can only contain objects with generation 0',
    );
  });

  it('writes object stream with correct structure', () => {
    const objStm = PDFObjectStream.of([
      { ref: PDFRef.of(5), object: PDFNumber.of(42) },
      { ref: PDFRef.of(7), object: PDFName.of('Test') },
    ]);

    const output = write(objStm);

    // Should contain ObjStm type
    expect(output).toContain('/Type /ObjStm');
    // Should have 2 objects
    expect(output).toContain('/N 2');
    // Should have First offset
    expect(output).toMatch(/\/First \d+/);
    // Should be compressed
    expect(output).toContain('/Filter /FlateDecode');
    // Should have stream markers
    expect(output).toContain('stream\n');
    expect(output).toContain('\nendstream');
  });

  it('includes dictionary objects in stream', () => {
    const dict = PDFDict.of({ Type: 'Page' });

    const objStm = PDFObjectStream.of([{ ref: PDFRef.of(3), object: dict }]);

    const output = write(objStm);

    expect(output).toContain('/Type /ObjStm');
    expect(output).toContain('/N 1');
  });
});
