import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

export class PDFNull extends PDFObject {
  static readonly Null = new PDFNull();

  private constructor() {
    super();
  }

  write(writer: PDFWriter): void {
    writer.appendString('null');
  }
}
