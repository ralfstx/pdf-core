import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFWriter } from '../core/pdf-writer.ts';

type Entry = {
  ref: PDFRef;
  offset: number;
  deleted: boolean;
};

/**
 * Represents a PDF cross-reference (xref) section, which maps object
 * numbers to their byte offsets in the PDF file.
 */
export class PDFXRefSection {
  private readonly entries: Entry[];

  /**
   * Constructs a new PDFXRefSection instance.
   */
  constructor() {
    this.entries = [];
  }

  /**
   * Adds an entry to the xref section.
   */
  addEntry(ref: PDFRef, offset: number, deleted?: boolean): void {
    if (this.entries.some((e) => e.ref.obj === ref.obj)) {
      throw new Error(`Duplicate entry for object ${ref.obj}`);
    }
    this.entries.push({ ref, offset, deleted: !!deleted });
  }

  /**
   * Writes the xref section to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    writer.appendString('xref\n');
    this.entries.sort((a, b) => a.ref.obj - b.ref.obj);
    if (this.entries.length === 0) {
      writer.appendString('0 0\n');
      return;
    }
    let startIdx = 0;
    let nextObjectNumber = this.entries[0].ref.obj;
    for (let idx = 0, len = this.entries.length; idx < len; idx++) {
      const entry = this.entries[idx];
      if (entry.ref.obj !== nextObjectNumber++) {
        this.writeSubsection(writer, this.entries.slice(startIdx, idx));
        startIdx = idx;
        nextObjectNumber = entry.ref.obj + 1;
      }
    }
    this.writeSubsection(writer, this.entries.slice(startIdx));
  }

  private writeSubsection(writer: PDFWriter, entries: Entry[]) {
    if (entries.length === 0) return; // should never be called with empty entries
    const firstObjectNumber = String(entries[0].ref.obj);
    writer.appendString(`${firstObjectNumber} ${entries.length}\n`);
    for (let idx = 0, len = entries.length; idx < len; idx++) {
      const entry = entries[idx];
      const entryOffset = String(entry.offset).padStart(10, '0');
      const entryGen = String(entry.ref.gen).padStart(5, '0');
      writer.appendString(`${entryOffset} ${entryGen} ${entry.deleted ? 'f' : 'n'} \n`);
    }
  }
}
