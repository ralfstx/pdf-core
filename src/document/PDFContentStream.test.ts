import { FlateDecodeFilter } from 'src/core/PDFStream.ts';
import { write } from 'src/core/test-utils.ts';
import { describe, expect, it } from 'vitest';

import { PDFContentStream } from './PDFContentStream.ts';
import { PDFOperation } from './PDFOperation.ts';

describe('PDFContentStream', () => {
  it('creates empty stream without filter', () => {
    const stream = new PDFContentStream();

    expect(stream.length).toBe(0);
    expect(stream.filter).toBeUndefined();
  });

  it('sets FlateDecode filter if compress is true', () => {
    const stream = new PDFContentStream({ compress: true });

    expect(new FlateDecodeFilter()).toBeInstanceOf(FlateDecodeFilter);
    expect(stream.filter?.name).toEqual('FlateDecode');
  });

  it('appends operations', () => {
    const stream = new PDFContentStream();

    stream.append(new PDFOperation('foo'));
    stream.append(new PDFOperation('bar', 23, true));

    expect(write(stream)).toBe('<<\n  /Length 16\n>>\nstream\nfoo\n23 true bar\nendstream\n');
  });
});
