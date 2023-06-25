import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFNumber extends PDFObject {
  readonly #str: string;

  static of(value: number): PDFNumber {
    return new PDFNumber(value);
  }

  constructor(value: number) {
    super();
    if (!isFinite(value)) {
      throw new Error('PDFNumber must be a finite number');
    }
    if (!(value >= -2_147_483_648 && value <= 2_147_483_647)) {
      throw new Error('PDFNumber out of range');
    }
    const string = value.toFixed(7);
    this.#str = string.includes('.') ? string.replace(/\.?0+$/, '') : string;
  }

  write(writer: PDFWriter): void {
    writer.write(this.#str);
  }

  toString(): string {
    return this.#str;
  }
}
