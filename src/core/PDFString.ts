import {
  BACKSLASH,
  BACKSPACE,
  CAPITAL_LETTER_A,
  CR,
  DIGIT_ZERO,
  FF,
  GT,
  LEFT_PAREN,
  LF,
  LT,
  RIGHT_PAREN,
  TAB,
} from './Chars.ts';
import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

export class PDFString extends PDFObject {
  readonly string: string;
  readonly isHex: boolean;

  static of(value: string): PDFString {
    return new PDFString(value);
  }

  static hex(value: string): PDFString {
    return new PDFString(value, true);
  }

  private constructor(value: string, hex = false) {
    super();
    this.string = value;
    this.isHex = hex;
    for (let idx = 0, len = this.string.length; idx < len; idx++) {
      const byte = this.string.charCodeAt(idx);
      if (byte > 255) {
        throw new Error('PDFString cannot contain multi-byte characters');
      }
    }
    Object.freeze(this);
  }

  write(writer: PDFWriter) {
    if (this.isHex) {
      this.#writeHexString(writer);
    } else {
      this.#writeLiteralString(writer);
    }
  }

  #writeHexString(writer: PDFWriter) {
    writer.appendByte(LT);
    for (let idx = 0, len = this.string.length; idx < len; idx++) {
      const byte = this.string.charCodeAt(idx);
      writer.appendByte(hexDigit(byte >> 4));
      writer.appendByte(hexDigit(byte & 0x0f));
    }
    writer.appendByte(GT);
  }

  #writeLiteralString(writer: PDFWriter) {
    writer.appendByte(LEFT_PAREN);
    for (let idx = 0, len = this.string.length; idx < len; idx++) {
      const byte = this.string.charCodeAt(idx);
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
        // only balanced parens are permitted in strings, escape all for safety
        writer.appendBytes([BACKSLASH, byte]);
      } else if (byte > 126) {
        // octal escape
        writer.appendBytes([
          BACKSLASH,
          hexDigit(byte >> 6),
          hexDigit((byte >> 3) & 7),
          hexDigit(byte & 7),
        ]);
      } else {
        writer.appendByte(byte);
      }
    }
    writer.appendByte(RIGHT_PAREN);
  }
}

function hexDigit(n: number): number {
  return n < 10 ? DIGIT_ZERO + n : CAPITAL_LETTER_A + (n - 10);
}
