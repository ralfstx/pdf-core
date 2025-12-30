import { deflate } from 'pako';

import { PDFDict } from './PDFDict.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFObject } from './PDFObject.ts';
import type { PDFWriter } from './PDFWriter.ts';

/**
 * Represents a filter that can be applied to a PDF stream.
 */
export type StreamFilter = {
  readonly name: string;
  readonly encode: (bytes: Uint8Array) => Uint8Array;
};

/**
 * A StreamFilter that applies Flate (zlib) compression to the stream data.
 */
export class FlateDecodeFilter implements StreamFilter {
  get name() {
    return 'FlateDecode';
  }

  encode(bytes: Uint8Array): Uint8Array {
    return deflate(bytes);
  }
}

/**
 * Represents a PDF stream object, which contains binary data along with optional filters.
 */
export class PDFStream extends PDFObject {
  /** The filter applied to the PDF stream, or `undefined` if no filter is applied. */
  readonly filter: StreamFilter | undefined;
  /**
   * The stream dictionary. Custom entries can be added here.
   * Note: `Length` and `Filter` are set automatically when writing.
   */
  readonly dict: PDFDict;

  private buffer: Uint8Array;
  #pos: number;

  /**
   * Creates a new PDFStream with optional initial contents and filter.
   */
  constructor(contents?: Uint8Array, opts?: { filter?: StreamFilter }) {
    super();
    this.filter = opts?.filter;
    this.dict = new PDFDict();
    this.buffer = contents ? Uint8Array.from(contents) : new Uint8Array(1024);
    this.#pos = contents?.length ?? 0;
  }

  /**
   * Appends bytes to the PDF stream.
   */
  appendBytes(bytes: Uint8Array): void {
    const newSize = this.#pos + bytes.byteLength;
    if (newSize > this.buffer.byteLength) {
      const newBuffer = new Uint8Array(newSize * 1.5);
      newBuffer.set(this.buffer);
      this.buffer = newBuffer;
    }
    this.buffer.set(bytes, this.#pos);
    this.#pos += bytes.byteLength;
  }

  /**
   * Returns a copy of the content of the PDF stream.
   */
  get content(): Uint8Array {
    return this.buffer.slice(0, this.#pos);
  }

  /**
   * Returns the length of the PDF stream content in bytes.
   */
  get length(): number {
    return this.#pos;
  }

  /**
   * Writes the PDF stream to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    const encoded = this.filter ? this.filter.encode(this.content) : this.content;
    // Build output dict: start with user entries, then add/override computed values
    const outputDict = new PDFDict();
    for (const [key, value] of this.dict) {
      outputDict.set(key, value);
    }
    outputDict.set('Length', PDFNumber.of(encoded.byteLength));
    if (this.filter) {
      outputDict.set('Filter', PDFName.of(this.filter.name));
    }
    outputDict.write(writer);
    writer.appendString('stream\n');
    writer.appendBytes(encoded);
    writer.ensureNewLine();
    writer.appendString('endstream\n');
  }
}
