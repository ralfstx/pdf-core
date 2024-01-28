import { DIGIT_ZERO, NUMBER_SIGN, SLASH } from './Chars.ts';
import { PDFObject } from './PDFObject.ts';
import { PDFWriter } from './PDFWriter.ts';

export class PDFName extends PDFObject {
  readonly #name: string;

  static of(value: PDFName | string): PDFName {
    return value instanceof PDFName ? value : new PDFName(value);
  }

  get name(): string {
    return this.#name;
  }

  constructor(value: string) {
    super();
    this.#name = value;
    for (let idx = 0, len = this.#name.length; idx < len; idx++) {
      const byte = this.#name.charCodeAt(idx);
      if (byte === 0) {
        throw new Error('PDFName cannot contain null bytes');
      }
      if (byte > 0xff) {
        throw new Error('PDFName cannot contain multi-byte characters');
      }
    }
  }

  write(writer: PDFWriter) {
    writer.appendByte(SLASH);
    for (let idx = 0, len = this.#name.length; idx < len; idx++) {
      const byte = this.#name.charCodeAt(idx);
      if (byte < 0x21 || byte > 0x7e || byte === NUMBER_SIGN) {
        writer.appendByte(NUMBER_SIGN);
        writer.appendByte(DIGIT_ZERO + (byte >> 4));
        writer.appendByte(DIGIT_ZERO + (byte & 0xf));
      } else {
        writer.appendByte(byte);
      }
    }
  }
}
