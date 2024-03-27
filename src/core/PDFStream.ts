import { deflate } from 'pako';

import { PDFDict } from './PDFDict.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFObject } from './PDFObject.ts';
import { PDFWriter } from './PDFWriter.ts';

export type StreamFilter = {
  readonly name: string;
  readonly encode: (bytes: Uint8Array) => Uint8Array;
};

export class FlateDecodeFilter implements StreamFilter {
  get name() {
    return 'FlateDecode';
  }

  encode(bytes: Uint8Array): Uint8Array {
    return deflate(bytes);
  }
}

export class PDFStream extends PDFObject {
  #contents: Uint8Array;
  #pos: number;
  #filter: StreamFilter | undefined;

  constructor(contents?: Uint8Array, opts?: { filter?: StreamFilter }) {
    super();
    this.#contents = contents ?? new Uint8Array(1024);
    this.#pos = contents ? this.#contents.byteLength : 0;
    this.#filter = opts?.filter;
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
    const dict = new PDFDict();
    const content = this.#contents.slice(0, this.#pos);
    const encoded = this.#filter ? this.#filter.encode(content) : content;
    dict.set('Length', PDFNumber.of(encoded.byteLength));
    if (this.#filter) {
      dict.set('Filter', PDFName.of(this.#filter.name));
    }
    dict.write(writer);
    writer.appendString('stream\n');
    writer.appendBytes(encoded);
    writer.ensureNewLine();
    writer.appendString('endstream\n');
  }
}
