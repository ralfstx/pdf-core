import {
  BACKSLASH,
  BACKSPACE,
  CR,
  DIGIT_ZERO,
  FF,
  LEFT_PAREN,
  LF,
  RIGHT_PAREN,
  TAB,
} from './Chars.js';
import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFString extends PDFObject {
  readonly #str: string;

  static of(value: string): PDFString {
    return new PDFString(value);
  }

  private constructor(value: string) {
    super();
    this.#str = value;
    for (let idx = 0, len = this.#str.length; idx < len; idx++) {
      const byte = this.#str.charCodeAt(idx);
      if (byte > 255) {
        throw new Error('PDFString cannot contain multi-byte characters');
      }
    }
  }

  write(writer: PDFWriter) {
    writer.appendByte(LEFT_PAREN);
    for (let idx = 0, len = this.#str.length; idx < len; idx++) {
      const byte = this.#str.charCodeAt(idx);
      if (byte === BACKSLASH) {
        writer.appendBytes([BACKSLASH, BACKSLASH]);
      } else if (byte === LF) {
        writer.appendBytes([BACKSLASH, 0x6e]);
      } else if (byte === CR) {
        writer.appendBytes([BACKSLASH, 0x72]);
      } else if (byte === TAB) {
        writer.appendBytes([BACKSLASH, 0x74]);
      } else if (byte === BACKSPACE) {
        writer.appendBytes([BACKSLASH, 0x62]);
      } else if (byte === FF) {
        writer.appendBytes([BACKSLASH, 0x66]);
      } else if (byte === LEFT_PAREN || byte === RIGHT_PAREN) {
        // only balanced parens are permitted in strings, escape them for safety
        writer.appendBytes([BACKSLASH, byte]);
      } else if (byte > 126) {
        // octal escape
        writer.appendBytes([
          BACKSLASH,
          DIGIT_ZERO + (byte >> 6),
          DIGIT_ZERO + ((byte >> 3) & 7),
          DIGIT_ZERO + (byte & 7),
        ]);
      } else {
        writer.appendByte(byte);
      }
    }
    writer.appendByte(RIGHT_PAREN);
  }
}
