import { PDFDict } from './PDFDict.js';
import { PDFNumber } from './PDFNumber.js';
import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFStream extends PDFObject {
  #contents: Uint8Array;
  #pos: number;

  constructor(contents?: Uint8Array) {
    super();
    this.#contents = contents ?? new Uint8Array(1024);
    this.#pos = contents ? this.#contents.byteLength : 0;
  }

  appendBytes(bytes: Uint8Array) {
    const newSize = this.#pos + bytes.byteLength;
    if (newSize > this.#contents.byteLength) {
      const newContents = new Uint8Array(newSize * 1.5);
      newContents.set(this.#contents);
      this.#contents = newContents;
    }
    this.#contents.set(bytes, this.#pos);
    this.#pos += bytes.byteLength;
  }

  write(writer: PDFWriter) {
    PDFDict.of({ Length: PDFNumber.of(this.#pos) }).write(writer);
    writer.write('stream\n');
    writer.appendBytes(this.#contents.slice(0, this.#pos));
    writer.ensureNewLine();
    writer.write('endstream\n');
  }
}
