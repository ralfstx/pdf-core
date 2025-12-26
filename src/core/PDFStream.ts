import { deflate } from 'pako';

import { PDFDict } from './PDFDict.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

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
  readonly filter: StreamFilter | undefined;
  #buffer: Uint8Array;
  #pos: number;

  constructor(contents?: Uint8Array, opts?: { filter?: StreamFilter }) {
    super();
    this.filter = opts?.filter;
    this.#buffer = contents ? Uint8Array.from(contents) : new Uint8Array(1024);
    this.#pos = contents?.length ?? 0;
  }

  appendBytes(bytes: Uint8Array) {
    const newSize = this.#pos + bytes.byteLength;
    if (newSize > this.#buffer.byteLength) {
      const newBuffer = new Uint8Array(newSize * 1.5);
      newBuffer.set(this.#buffer);
      this.#buffer = newBuffer;
    }
    this.#buffer.set(bytes, this.#pos);
    this.#pos += bytes.byteLength;
  }

  get content() {
    return this.#buffer.slice(0, this.#pos);
  }

  get length() {
    return this.#pos;
  }

  write(writer: PDFWriter) {
    const encoded = this.filter ? this.filter.encode(this.content) : this.content;
    const dict = new PDFDict();
    dict.set('Length', PDFNumber.of(encoded.byteLength));
    if (this.filter) {
      dict.set('Filter', PDFName.of(this.filter.name));
    }
    dict.write(writer);
    writer.appendString('stream\n');
    writer.appendBytes(encoded);
    writer.ensureNewLine();
    writer.appendString('endstream\n');
  }
}
