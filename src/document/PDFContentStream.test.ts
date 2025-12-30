import { describe, expect, it } from 'vitest';

import { FlateDecodeFilter } from '../core/PDFStream.ts';
import { write } from '../core/test-utils.ts';
import { PDFContentStream } from './PDFContentStream.ts';
import { PDFInstruction } from './PDFInstruction.ts';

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

  it('appends single instructions', () => {
    const stream = new PDFContentStream();

    stream.append(new PDFInstruction('foo'));
    stream.append(new PDFInstruction('bar', 23, true));

    expect(write(stream)).toBe('<<\n  /Length 16\n>>\nstream\nfoo\n23 true bar\nendstream\n');
  });

  it('appends multiple instructions at once', () => {
    const stream = new PDFContentStream();

    stream.append(new PDFInstruction('foo'), new PDFInstruction('bar', 23, true));

    expect(write(stream)).toBe('<<\n  /Length 16\n>>\nstream\nfoo\n23 true bar\nendstream\n');
  });

  it('appends no instructions when none are provided', () => {
    const stream = new PDFContentStream();

    stream.append();

    expect(write(stream)).toBe('<<\n  /Length 0\n>>\nstream\nendstream\n');
  });
});
