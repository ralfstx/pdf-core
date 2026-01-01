import { deflate } from 'pako';

import { PDFDict } from './pdf-dict.ts';
import { PDFName } from './pdf-name.ts';
import { PDFNumber } from './pdf-number.ts';
import { PDFObject } from './pdf-object.ts';
import type { PDFWriter } from './pdf-writer.ts';

/**
 * Represents a PDF stream object, which contains binary data along with
 * a stream dictionary.
 */
export class PDFStream extends PDFObject {
  private readonly compress: boolean;
  private readonly _content: Uint8Array;

  /**
   * The stream dictionary. Custom entries can be added here.
   * Note: `Length` is set automatically when writing.
   */
  readonly dict: PDFDict;

  /**
   * Creates a PDFStream with the given content and optional dictionary.
   * The content is stored as-is without compression.
   */
  static of(content: Uint8Array, dict?: PDFDict): PDFStream {
    return new PDFStream(content, dict instanceof PDFDict ? dict : dict ? PDFDict.of(dict) : undefined, false);
  }

  /**
   * Creates a PDFStream with the given content and optional dictionary.
   * The content will be compressed using FlateDecode when written.
   */
  static compressed(content: Uint8Array, dict?: PDFDict): PDFStream {
    return new PDFStream(content, dict, true);
  }

  private constructor(content: Uint8Array, dict: PDFDict | undefined, compress: boolean) {
    super();
    this._content = content;
    this.dict = dict ?? new PDFDict();
    this.compress = compress;
  }

  /**
   * Returns a copy of the content of the PDF stream.
   */
  get content(): Readonly<Uint8Array> {
    return this._content.slice();
  }

  /**
   * Writes the PDF stream to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    const encoded = this.compress ? deflate(this.content) : this.content;
    // Build output dict: start with user entries, then add/override computed values
    const outputDict = new PDFDict();
    for (const [key, value] of this.dict) {
      outputDict.set(key, value);
    }
    outputDict.set('Length', PDFNumber.of(encoded.byteLength));
    if (this.compress) {
      outputDict.set('Filter', PDFName.of('FlateDecode'));
    }
    outputDict.write(writer);
    writer.appendString('stream\n');
    writer.appendBytes(encoded);
    writer.appendString('\nendstream\n');
  }
}
