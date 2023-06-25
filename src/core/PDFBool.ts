import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFBool extends PDFObject {
  readonly #value: boolean;

  static readonly True = new PDFBool(true);
  static readonly False = new PDFBool(false);

  static of(value: boolean): PDFBool {
    return value ? PDFBool.True : PDFBool.False;
  }

  private constructor(value: boolean) {
    super();
    this.#value = value;
  }

  write(writer: PDFWriter): void {
    writer.write(this.#value ? 'true' : 'false');
  }
}
