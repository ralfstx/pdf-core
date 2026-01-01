import { beforeEach, describe, expect, it } from 'vitest';

import { GT, LF, LT } from './chars.ts';
import { PDFWriter } from './pdf-writer.ts';

describe('PDFWriter', () => {
  let writer: PDFWriter;

  beforeEach(() => {
    writer = new PDFWriter();
  });

  describe('position', () => {
    it('starts with 0', () => {
      expect(writer.position).toBe(0);
    });
  });

  describe('column', () => {
    it('starts with 0', () => {
      expect(writer.column).toBe(0);
    });
  });

  describe('indentation', () => {
    it('starts with 0', () => {
      writer.appendIndent();
      writer.appendString('x');

      expect(str(writer.getBytes())).toBe('x');
    });

    it('indents with two spaces', () => {
      writer.indent();
      writer.appendIndent();
      writer.appendString('x\n');
      writer.indent();
      writer.appendIndent();
      writer.appendString('y\n');

      expect(str(writer.getBytes())).toBe('  x\n    y\n');
    });

    it('does not unindent beyond zero', () => {
      writer.indent();
      writer.appendIndent();
      writer.appendString('x\n');
      writer.unindent();
      writer.unindent();
      writer.appendIndent();
      writer.appendString('y');

      expect(str(writer.getBytes())).toBe('  x\ny');
    });
  });

  describe('appendString', () => {
    it('appends a string', () => {
      writer.appendString('xyz');

      expect(str(writer.getBytes())).toBe('xyz');
    });

    it('increments position and column', () => {
      writer.appendString('x\ny');

      expect(writer.position).toBe(3);
      expect(writer.column).toBe(1);
    });

    it('grows the buffer', () => {
      writer.appendString('x'.repeat(8192));

      expect(writer.position).toBe(8192);
      expect(writer.getBytes().length).toBe(8192);
    });
  });

  describe('appendByte', () => {
    it('appends a byte', () => {
      writer.appendByte(LT);

      expect(str(writer.getBytes())).toBe('<');
    });

    it('increments position and column', () => {
      writer.appendByte(LT);
      writer.appendByte(LF);
      writer.appendByte(GT);

      expect(writer.position).toBe(3);
      expect(writer.column).toBe(1);
    });

    it('grows the buffer', () => {
      for (let i = 0; i < 8192; i++) {
        writer.appendByte(0);
      }

      expect(writer.position).toBe(8192);
      expect(writer.getBytes().length).toBe(8192);
    });
  });

  describe('appendBytes', () => {
    it('appends bytes', () => {
      writer.appendBytes(new Uint8Array([LT, LF, GT]));

      expect(str(writer.getBytes())).toBe('<\n>');
    });

    it('increments position and column', () => {
      writer.appendBytes(new Uint8Array([LT, LF, GT]));

      expect(writer.position).toBe(3);
      expect(writer.column).toBe(1);
    });

    it('grows the buffer', () => {
      writer.appendBytes(new Uint8Array(8192));

      expect(writer.position).toBe(8192);
      expect(writer.getBytes().length).toBe(8192);
    });
  });

  describe('ensureNewLine', () => {
    it('adds a newline if not present', () => {
      writer.appendString('x');
      writer.ensureNewLine();

      expect(str(writer.getBytes())).toBe('x\n');
    });

    it('does not add a newline if already present', () => {
      writer.appendString('x\n');
      writer.ensureNewLine();

      expect(str(writer.getBytes())).toBe('x\n');
    });
  });
});

function str(bytes: Uint8Array) {
  return new TextDecoder().decode(bytes);
}
