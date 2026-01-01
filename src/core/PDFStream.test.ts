import { describe, expect, it } from 'vitest';

import { FlateDecodeFilter, PDFStream } from './PDFStream.ts';
import { write } from './test-utils.ts';

describe('PDFStream', () => {
  describe('constructor', () => {
    it('creates empty stream', () => {
      const stream = new PDFStream();

      expect(write(stream)).toBe('<<\n  /Length 0\n>>\nstream\nendstream\n');
    });

    it('creates stream with contents', () => {
      const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(write(stream)).toBe('<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });

    it('creates stream with contents and filter', () => {
      const filter = { name: 'Test', encode: (content: Uint8Array) => content.slice(0, -1) };
      const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]), { filter });

      expect(write(stream)).toBe('<<\n  /Length 2\n  /Filter /Test\n>>\nstream\n\x46\x6f\nendstream\n');
    });
  });

  describe('appendBytes', () => {
    it('appends empty array', () => {
      const stream = new PDFStream(new Uint8Array([0x00, 0x01, 0x02]));

      stream.appendBytes(new Uint8Array());

      expect(write(stream)).toBe('<<\n  /Length 3\n>>\nstream\n\x00\x01\x02\nendstream\n');
    });

    it('appends bytes', () => {
      const stream = new PDFStream(new Uint8Array([0x00, 0x01, 0x02]));

      stream.appendBytes(new Uint8Array([0x03, 0x04]));

      expect(write(stream)).toBe('<<\n  /Length 5\n>>\nstream\n\x00\x01\x02\x03\x04\nendstream\n');
    });
  });

  describe('write', () => {
    it('writes empty stream', () => {
      const stream = new PDFStream();

      expect(write(stream)).toBe('<<\n  /Length 0\n>>\nstream\nendstream\n');
    });

    it('escapes non-ascii characters with octal codes', () => {
      const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(write(stream)).toBe('<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });
  });

  it('provides access to content and length', () => {
    const stream = new PDFStream(new Uint8Array([0x01, 0x02]));
    stream.appendBytes(new Uint8Array([0x03, 0x04]));

    expect(stream.content).toEqual(new Uint8Array([0x01, 0x02, 0x03, 0x04]));
    expect(stream.length).toBe(4);
  });

  it('exposes filter property', () => {
    const filter = { name: 'Test', encode: (content: Uint8Array) => content.slice(0, -1) };
    const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]), { filter });

    expect(stream.filter).toBe(filter);
  });

  it('allows adding custom entries to dict', () => {
    const stream = new PDFStream(new Uint8Array([0x46, 0x6f, 0x6f]));

    stream.dict.set('Subtype', 'application/pdf');

    expect(write(stream)).toBe('<<\n  /Subtype /application#2Fpdf\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
  });
});

describe('FlateDecodeFilter', () => {
  it('encodes stream', () => {
    const filter = new FlateDecodeFilter();
    const content = new Uint8Array(Array.from({ length: 1024 }, (_, i) => i % 256));

    const stream = new PDFStream(content, { filter });

    expect(write(stream)).toMatch(/^<<\n {2}\/Length 286\n {2}\/Filter \/FlateDecode\n>>\nstream\n/);
  });
});
