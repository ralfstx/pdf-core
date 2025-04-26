import { type PDFRef } from 'src/core/PDFRef.ts';
import { type PDFWriter } from 'src/core/PDFWriter.ts';

type Entry = {
  ref: PDFRef;
  offset: number;
  deleted: boolean;
};

export class PDFXRefSection {
  private readonly entries: Entry[];

  constructor() {
    this.entries = [];
  }

  addEntry(ref: PDFRef, offset: number, deleted?: boolean): void {
    this.entries.push({ ref, offset, deleted: !!deleted });
  }

  write(writer: PDFWriter) {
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
        this.#writeSubsection(writer, this.entries.slice(startIdx, idx));
        startIdx = idx;
        nextObjectNumber = this.entries[idx + 1]?.ref.obj ?? 0;
      }
    }
    this.#writeSubsection(writer, this.entries.slice(startIdx));
  }

  #writeSubsection(writer: PDFWriter, entries: Entry[]) {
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
