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
    return new PDFStream(content, dict ? cloneDict(dict) : new PDFDict());
  }

  /**
   * Creates a PDFStream with the given content and optional dictionary.
   * The content will be compressed using FlateDecode.
   */
  static compressed(content: Uint8Array, dict?: PDFDict): PDFStream {
    const newDict = dict ? cloneDict(dict) : new PDFDict();
    newDict.set('Filter', PDFName.of('FlateDecode'));
    return new PDFStream(deflate(content), newDict);
  }

  private constructor(content: Uint8Array, dict: PDFDict) {
    super();
    this._content = content;
    this.dict = dict;
  }

  /**
   * Returns a copy of the content of the PDF stream.
   */
  get content(): Readonly<Uint8Array> {
    return this._content;
  }

  /**
   * Writes the PDF stream to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    const outputDict = cloneDict(this.dict);
    outputDict.set('Length', PDFNumber.of(this.content.byteLength));
    outputDict.write(writer);
    writer.appendString('stream\n');
    writer.appendBytes(this.content);
    writer.appendString('\nendstream\n');
  }
}

function cloneDict(dict: PDFDict): PDFDict {
  const newDict = new PDFDict();
  for (const [key, value] of dict) {
    newDict.set(key, value);
  }
  return newDict;
}
