import { PDFDict } from './PDFDict.js';
import { PDFNumber } from './PDFNumber.js';
import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFStream extends PDFObject {
  #contents: Uint8Array;
  #dict: PDFDict;

  constructor(contents: Uint8Array) {
    super();
    this.#contents = contents;
    this.#dict = PDFDict.of({ Length: PDFNumber.of(this.#contents.byteLength) });
  }

  write(writer: PDFWriter) {
    this.#dict.write(writer);
    writer.write('stream\n');
    writer.appendBytes(this.#contents);
    writer.ensureNewLine();
    writer.write('endstream\n');
  }
}
