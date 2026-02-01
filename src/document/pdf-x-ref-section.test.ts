import { describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { write } from '../core/test-utils.ts';
import { PDFXRefSection } from './pdf-x-ref-section.ts';

describe('PDFXRefSection', () => {
  describe('addEntry', () => {
    it('throws on duplicate object number', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(1, 0), 11);

      expect(() => xref.addEntry(PDFRef.of(1, 1), 22)).toThrow('Duplicate entry for object 1');
    });
  });

  describe('write', () => {
    it('writes empty xref section', () => {
      const xref = new PDFXRefSection();

      expect(write(xref)).toBe('xref\n' + '0 0\n');
    });

    it('writes subsection with one entry', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 23, true);

      expect(write(xref)).toBe('xref\n' + '0 1\n' + '0000000023 65535 f \n');
    });

    it('writes subsection with multiple entries', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 23, true);
      xref.addEntry(PDFRef.of(1, 0), 42);
      xref.addEntry(PDFRef.of(2, 1), 71);

      expect(write(xref)).toBe(
        'xref\n' + '0 3\n' + '0000000023 65535 f \n' + '0000000042 00000 n \n' + '0000000071 00001 n \n',
      );
    });

    it('writes multiple subsections (last subsection with single entry)', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(1, 0), 11);
      xref.addEntry(PDFRef.of(2, 1), 22);

      xref.addEntry(PDFRef.of(5, 0), 55);

      expect(write(xref)).toBe(
        'xref\n' + '1 2\n' + '0000000011 00000 n \n' + '0000000022 00001 n \n' + '5 1\n' + '0000000055 00000 n \n',
      );
    });

    it('writes multiple subsections (last subsection with multiple entries)', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(1, 0), 11);
      xref.addEntry(PDFRef.of(2, 1), 22);

      xref.addEntry(PDFRef.of(5, 2), 55);
      xref.addEntry(PDFRef.of(6, 3), 66);

      expect(write(xref)).toBe(
        'xref\n' +
          '1 2\n' +
          '0000000011 00000 n \n' +
          '0000000022 00001 n \n' +
          '5 2\n' +
          '0000000055 00002 n \n' +
          '0000000066 00003 n \n',
      );
    });

    it('writes multiple non-consecutive single-entry subsections', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(1, 0), 11);
      xref.addEntry(PDFRef.of(3, 0), 33);
      xref.addEntry(PDFRef.of(5, 0), 55);

      expect(write(xref)).toBe(
        'xref\n' +
          '1 1\n' +
          '0000000011 00000 n \n' +
          '3 1\n' +
          '0000000033 00000 n \n' +
          '5 1\n' +
          '0000000055 00000 n \n',
      );
    });

    it('throws when writing type 2 entries to traditional xref', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100);
      xref.addObjectStreamEntry(PDFRef.of(2, 0), 10, 0);

      expect(() => write(xref)).toThrow('Cannot write type 2 entries to traditional xref table');
    });
  });

  describe('addObjectStreamEntry', () => {
    it('throws on duplicate object number', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(1, 0), 11);

      expect(() => xref.addObjectStreamEntry(PDFRef.of(1, 0), 10, 0)).toThrow('Duplicate entry for object 1');
    });

    it('tracks object stream entries', () => {
      const xref = new PDFXRefSection();
      xref.addObjectStreamEntry(PDFRef.of(5, 0), 10, 0);
      xref.addObjectStreamEntry(PDFRef.of(6, 0), 10, 1);

      expect(xref.hasObjectStreamEntries()).toBe(true);
    });
  });

  describe('hasObjectStreamEntries', () => {
    it('returns false when no type 2 entries exist', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100);

      expect(xref.hasObjectStreamEntries()).toBe(false);
    });

    it('returns true when type 2 entries exist', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addObjectStreamEntry(PDFRef.of(2, 0), 10, 0);

      expect(xref.hasObjectStreamEntries()).toBe(true);
    });
  });

  describe('writeAsStream', () => {
    it('writes xref stream with correct structure', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100);
      xref.addEntry(PDFRef.of(2, 0), 200);

      const writer = new PDFWriter();
      const catalogRef = PDFRef.of(1);
      const fileId = PDFString.ofBytes(new Uint8Array(16));

      xref.writeAsStream(writer, 2, {
        Root: catalogRef,
        ID: PDFArray.of([fileId, fileId]),
      });

      const output = new TextDecoder().decode(writer.getBytes());

      expect(output).toContain('3 0 obj');
      expect(output).toContain('/Type /XRef');
      expect(output).toContain('/Size 4');
      expect(output).toMatch(/\/W \[\d+ \d+ \d+\]/);
      expect(output).toContain('/Filter /FlateDecode');
      expect(output).toContain('/Root 1 0 R');
      expect(output).toContain('/ID');
      expect(output).toContain('stream\n');
      expect(output).toContain('\nendstream');
      expect(output).toContain('endobj');
    });

    it('includes Info reference when provided', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100);

      const writer = new PDFWriter();
      const fileId = PDFString.ofBytes(new Uint8Array(16));

      xref.writeAsStream(writer, 1, {
        Root: PDFRef.of(1),
        Info: PDFRef.of(5),
        ID: PDFArray.of([fileId, fileId]),
      });

      const output = new TextDecoder().decode(writer.getBytes());

      expect(output).toContain('/Info 5 0 R');
    });

    it('handles type 2 entries for object streams', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100); // Catalog
      xref.addObjectStreamEntry(PDFRef.of(2, 0), 5, 0); // In object stream 5, index 0
      xref.addObjectStreamEntry(PDFRef.of(3, 0), 5, 1); // In object stream 5, index 1
      xref.addEntry(PDFRef.of(5, 0), 300); // Object stream itself

      const writer = new PDFWriter();
      const fileId = PDFString.ofBytes(new Uint8Array(16));

      const offset = xref.writeAsStream(writer, 5, {
        Root: PDFRef.of(1),
        ID: PDFArray.of([fileId, fileId]),
      });

      expect(offset).toBe(0);
      const output = new TextDecoder().decode(writer.getBytes());
      expect(output).toContain('/Type /XRef');
      expect(output).toContain('/Size 7');
    });

    it('omits /Index for contiguous entries starting at 0', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100);
      xref.addEntry(PDFRef.of(2, 0), 200);

      const writer = new PDFWriter();
      const fileId = PDFString.ofBytes(new Uint8Array(16));

      xref.writeAsStream(writer, 2, {
        Root: PDFRef.of(1),
        ID: PDFArray.of([fileId, fileId]),
      });

      const output = new TextDecoder().decode(writer.getBytes());

      expect(output).not.toContain('/Index');
    });

    it('includes /Index when entries have gaps', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);
      xref.addEntry(PDFRef.of(1, 0), 100);
      // gap at object 2
      xref.addEntry(PDFRef.of(3, 0), 300);

      const writer = new PDFWriter();
      const fileId = PDFString.ofBytes(new Uint8Array(16));

      xref.writeAsStream(writer, 3, {
        Root: PDFRef.of(1),
        ID: PDFArray.of([fileId, fileId]),
      });

      const output = new TextDecoder().decode(writer.getBytes());

      expect(output).toContain('/Index');
      // Subsections: [0, 2] for obj 0-1, [3, 2] for obj 3 + xref stream (obj 4)
      expect(output).toContain('/Index [0 2 3 2]');
    });

    it('includes /Index when entries do not start at 0', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(3, 0), 300);
      xref.addEntry(PDFRef.of(4, 0), 400);

      const writer = new PDFWriter();
      const fileId = PDFString.ofBytes(new Uint8Array(16));

      xref.writeAsStream(writer, 4, {
        Root: PDFRef.of(3),
        ID: PDFArray.of([fileId, fileId]),
      });

      const output = new TextDecoder().decode(writer.getBytes());

      expect(output).toContain('/Index');
      // Subsections: [3, 3] for obj 3, 4, and xref stream (obj 5)
      expect(output).toContain('/Index [3 3]');
    });

    it('returns the byte offset where xref stream was written', () => {
      const xref = new PDFXRefSection();
      xref.addEntry(PDFRef.of(0, 65535), 0, true);

      const writer = new PDFWriter();
      writer.appendString('Some preceding content\n');

      const fileId = PDFString.ofBytes(new Uint8Array(16));
      const offset = xref.writeAsStream(writer, 0, {
        Root: PDFRef.of(1),
        ID: PDFArray.of([fileId, fileId]),
      });

      expect(offset).toBe(23); // Length of "Some preceding content\n"
    });
  });
});
