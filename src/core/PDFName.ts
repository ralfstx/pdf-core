import {
  CAPITAL_LETTER_A,
  DIGIT_ZERO,
  GT,
  LEFT_CURLY_BRACE,
  LEFT_PAREN,
  LEFT_SQUARE_BRACKET,
  LT,
  NUMBER_SIGN,
  PERCENT,
  RIGHT_CURLY_BRACE,
  RIGHT_PAREN,
  RIGHT_SQUARE_BRACKET,
  SLASH,
} from './Chars.ts';
import { PDFObject } from './PDFObject.ts';
import type { PDFWriter } from './PDFWriter.ts';

/**
 * Represents a PDF name object, which is an atomic symbol uniquely
 * defined by a sequence of characters.
 */
export class PDFName extends PDFObject {
  /** The string value of the PDFName. */
  readonly name: string;

  /**
   * Creates a PDFName from a string or returns the given PDFName.
   */
  static of(value: PDFName | string): PDFName {
    return typeof value === 'string' ? new PDFName(value) : value;
  }

  /**
   * Creates a PDFName from a string.
   */
  constructor(value: string) {
    super();
    this.name = value;
    for (let idx = 0, len = this.name.length; idx < len; idx++) {
      const byte = this.name.charCodeAt(idx);
      if (byte === 0) {
        throw new Error('PDFName cannot contain null bytes');
      }
      if (byte > 0xff) {
        throw new Error('PDFName cannot contain multi-byte characters');
      }
    }
  }

  /**
   * Writes the PDF name to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    writer.appendByte(SLASH);
    for (let idx = 0, len = this.name.length; idx < len; idx++) {
      const byte = this.name.charCodeAt(idx);
      if (needsEscape(byte)) {
        writer.appendByte(NUMBER_SIGN);
        writer.appendByte(hexDigit(byte >> 4));
        writer.appendByte(hexDigit(byte & 0xf));
      } else {
        writer.appendByte(byte);
      }
    }
  }
}

function needsEscape(byte: number): boolean {
  // Escape control characters, high-byte characters, and PDF delimiters
  return (
    byte < 0x21 ||
    byte > 0x7e ||
    byte === NUMBER_SIGN ||
    byte === PERCENT ||
    byte === LEFT_PAREN ||
    byte === RIGHT_PAREN ||
    byte === SLASH ||
    byte === LT ||
    byte === GT ||
    byte === LEFT_SQUARE_BRACKET ||
    byte === RIGHT_SQUARE_BRACKET ||
    byte === LEFT_CURLY_BRACE ||
    byte === RIGHT_CURLY_BRACE
  );
}

function hexDigit(n: number): number {
  return n < 10 ? DIGIT_ZERO + n : CAPITAL_LETTER_A + (n - 10);
}
