import { describe, expect, it } from 'vitest';

import { PDFDict } from './pdf-dict.ts';
import { PDFStream } from './pdf-stream.ts';
import { write } from './test-utils.ts';

describe('PDFStream', () => {
  describe('of', () => {
    it('creates stream with content', () => {
      const stream = PDFStream.of(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(write(stream)).toBe('<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });

    it('creates stream with content and dict', () => {
      const dict = PDFDict.of({ Subtype: 'Image' });
      const stream = PDFStream.of(new Uint8Array([0x46, 0x6f, 0x6f]), dict);

      expect(write(stream)).toBe('<<\n  /Subtype /Image\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });

    it('uses passed dict instance', () => {
      const dict = new PDFDict();
      const stream = PDFStream.of(new Uint8Array([0x46, 0x6f, 0x6f]), dict);

      dict.set('Custom', 'Value');

      expect(stream.dict).toBe(dict);
      expect(write(stream)).toBe('<<\n  /Custom /Value\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });
  });

  describe('compressed', () => {
    it('creates compressed stream', () => {
      const content = new Uint8Array(Array.from({ length: 1024 }, (_, i) => i % 256));

      const stream = PDFStream.compressed(content);

      expect(write(stream)).toMatch(/^<<\n {2}\/Length 286\n {2}\/Filter \/FlateDecode\n>>\nstream\n/);
    });

    it('creates compressed stream with dict', () => {
      const dict = PDFDict.of({ Subtype: 'Image' });
      const content = new Uint8Array(Array.from({ length: 1024 }, (_, i) => i % 256));

      const stream = PDFStream.compressed(content, dict);

      expect(write(stream)).toMatch(
        /^<<\n {2}\/Subtype \/Image\n {2}\/Length 286\n {2}\/Filter \/FlateDecode\n>>\nstream\n/,
      );
    });
  });

  describe('content', () => {
    it('provides access to content', () => {
      const stream = PDFStream.of(new Uint8Array([0x01, 0x02]));

      expect(stream.content).toEqual(new Uint8Array([0x01, 0x02]));
    });
  });

  describe('write', () => {
    it('writes uncompressed stream to writer', () => {
      const stream = PDFStream.of(new Uint8Array([0x46, 0x6f, 0x6f]));

      expect(write(stream)).toBe('<<\n  /Length 3\n>>\nstream\nFoo\nendstream\n');
    });

    it('writes compressed stream to writer', () => {
      const content = new Uint8Array(Array.from({ length: 1024 }, (_, i) => i % 256));
      const stream = PDFStream.compressed(content);

      expect(write(stream)).toMatch(/^<<\n {2}\/Length 286\n {2}\/Filter \/FlateDecode\n>>\nstream\n/);
    });

    it('writes empty content correctly', () => {
      const stream = PDFStream.of(new Uint8Array([]));

      expect(write(stream)).toBe('<<\n  /Length 0\n>>\nstream\n\nendstream\n');
    });

    it('writes content with trailing newlines correctly', () => {
      const stream = PDFStream.of(new Uint8Array(['\x41', '\x0a', '\x0a'].map((c) => c.charCodeAt(0))));

      expect(write(stream)).toBe('<<\n  /Length 3\n>>\nstream\nA\n\n\nendstream\n');
    });
  });
});
