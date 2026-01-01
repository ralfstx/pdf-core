import { describe, expect, it } from 'vitest';

import { write } from '../core/test-utils.ts';
import { PDFContentStream } from './pdf-content-stream.ts';
import { PDFInstruction } from './pdf-instruction.ts';

describe('PDFContentStream', () => {
  describe('constructor', () => {
    it('creates empty stream', () => {
      const stream = new PDFContentStream();

      expect(stream.content.byteLength).toBe(0);
    });
  });

  describe('appendInstructions', () => {
    it('appends single instructions', () => {
      const stream = new PDFContentStream();

      stream.appendInstructions(new PDFInstruction('foo'));
      stream.appendInstructions(new PDFInstruction('bar', 23, true));

      expect(write(stream.build())).toBe('<<\n  /Length 16\n>>\nstream\nfoo\n23 true bar\n\nendstream\n');
    });

    it('appends multiple instructions at once', () => {
      const stream = new PDFContentStream();

      stream.appendInstructions(new PDFInstruction('foo'), new PDFInstruction('bar', 23, true));

      expect(write(stream.build())).toBe('<<\n  /Length 16\n>>\nstream\nfoo\n23 true bar\n\nendstream\n');
    });

    it('appends no instructions when none are provided', () => {
      const stream = new PDFContentStream();

      stream.appendInstructions();

      expect(write(stream.build())).toBe('<<\n  /Length 0\n>>\nstream\n\nendstream\n');
    });
  });

  describe('toStream', () => {
    it('creates uncompressed PDFStream by default', () => {
      const stream = new PDFContentStream();
      stream.appendInstructions(new PDFInstruction('foo'));

      const pdfStream = stream.build();

      expect(write(pdfStream)).toBe('<<\n  /Length 4\n>>\nstream\nfoo\n\nendstream\n');
    });

    it('creates compressed PDFStream when specified', () => {
      const stream = new PDFContentStream();
      stream.appendInstructions(new PDFInstruction('foo'));

      const pdfStream = stream.build({ compress: true });

      expect(write(pdfStream)).toMatch(
        /^<<\n {2}\/Length \d+\n {2}\/Filter \/FlateDecode\n>>\nstream\n.*?\nendstream\n/,
      );
    });
  });
});
