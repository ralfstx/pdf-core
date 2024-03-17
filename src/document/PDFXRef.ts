import { PDFRef } from '../core/PDFRef.ts';
import { PDFWriter } from '../core/PDFWriter.ts';

type Entry = {
  ref: PDFRef;
  offset: number;
  deleted: boolean;
};

export class PDFXRef {
  #entries: Entry[];

  constructor() {
    this.#entries = [];
  }

  addEntry(ref: PDFRef, offset: number, deleted?: boolean): void {
    this.#entries.push({ ref, offset, deleted: !!deleted });
  }

  write(writer: PDFWriter) {
    writer.appendString('xref\n');
    this.#entries.sort((a, b) => a.ref.obj - b.ref.obj);
    let startIdx = 0;
    let nextObjectNumber = 0;
    for (let idx = 0, len = this.#entries.length; idx < len; idx++) {
      const entry = this.#entries[idx];
      if (entry.ref.obj !== nextObjectNumber++) {
        this.writeSubsection(writer, this.#entries.slice(startIdx, idx));
        startIdx = idx;
      }
    }
    this.writeSubsection(writer, this.#entries.slice(startIdx));
  }

  private writeSubsection(writer: PDFWriter, entries: Entry[]) {
    const length = entries.length;
    if (length === 0) return;
    const firstObjectNumber = String(entries[0].ref.obj);
    writer.appendString(`${firstObjectNumber} ${length}\n`);
    for (let idx = 0, len = entries.length; idx < len; idx++) {
      const entry = entries[idx];
      const entryOffset = String(entry.offset).padStart(10, '0');
      const entryGen = String(entry.ref.gen).padStart(5, '0');
      writer.appendString(`${entryOffset} ${entryGen} ${entry.deleted ? 'f' : 'n'} \n`);
    }
  }
}
