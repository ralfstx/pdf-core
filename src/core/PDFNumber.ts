import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

export class PDFNumber extends PDFObject {
  readonly number: number;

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
    this.number = value;
    Object.freeze(this);
  }

  write(writer: PDFWriter): void {
    const string = this.number.toFixed(7).replace(/\.?0+$/, '');
    writer.appendString(string);
  }
}
