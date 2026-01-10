import { deflate } from 'pako';
import { describe, expect, it } from 'vitest';

import { PDFDict } from './pdf-dict.ts';
import { PDFStream } from './pdf-stream.ts';
import { write } from './test-utils.ts';

describe('PDFStream', () => {
  describe('of', () => {
    it('creates stream with content', () => {
      const content = new Uint8Array([0x46, 0x6f, 0x6f]);

      const stream = PDFStream.of(content);

      expect(stream.dict).toEqual(PDFDict.of({}));
      expect(stream.content).toBe(content);
    });

    it('creates stream with content and dict', () => {
      const dict = PDFDict.of({ Subtype: 'Image' });
      const content = new Uint8Array([0x46, 0x6f, 0x6f]);

      const stream = PDFStream.of(content, dict);

      expect(stream.dict).toEqual(PDFDict.of({ Subtype: 'Image' }));
      expect(stream.dict).not.toBe(dict);
      expect(stream.content).toBe(content);
    });

    it('uses passed dict instance', () => {
      const dict = new PDFDict();
      dict.set('Foo', 1);
      const content = new Uint8Array([0x46, 0x6f, 0x6f]);

      const stream = PDFStream.of(content, dict);

      expect(stream.dict).toEqual(PDFDict.of({ Foo: 1 }));
      expect(stream.dict).not.toBe(dict);
      expect(stream.content).toBe(content);
    });
  });

  describe('compressed', () => {
    it('creates compressed stream', () => {
      const content = new Uint8Array(Array.from({ length: 1024 }, (_, i) => i % 256));

      const stream = PDFStream.compressed(content);

      expect(stream.dict).toEqual(PDFDict.of({ Filter: 'FlateDecode' }));
      expect(stream.content).toEqual(deflate(content));
    });

    it('creates compressed stream with dict', () => {
      const dict = PDFDict.of({ Subtype: 'Image' });
      const content = new Uint8Array(Array.from({ length: 1024 }, (_, i) => i % 256));

      const stream = PDFStream.compressed(content, dict);

      expect(stream.dict).toEqual(PDFDict.of({ Subtype: 'Image', Filter: 'FlateDecode' }));
      expect(stream.dict).not.toBe(dict);
      expect(stream.content).toEqual(deflate(content));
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

      expect(write(stream)).toMatch(/^<<\n {2}\/Filter \/FlateDecode\n {2}\/Length 286\n>>\nstream\n/);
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
