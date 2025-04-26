import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

export class PDFBool extends PDFObject {
  readonly value: boolean;

  static readonly True = new PDFBool(true);
  static readonly False = new PDFBool(false);

  static of(value: boolean): PDFBool {
    return value ? PDFBool.True : PDFBool.False;
  }

  private constructor(value: boolean) {
    super();
    this.value = value;
    Object.freeze(this);
  }

  write(writer: PDFWriter): void {
    writer.appendString(this.value ? 'true' : 'false');
  }
}
