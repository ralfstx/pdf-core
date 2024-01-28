import { str } from '../util.ts';
import { PDFWriter } from './PDFWriter.ts';

export abstract class PDFObject {
  abstract write(writer: PDFWriter): void;

  toString() {
    const writer = new PDFWriter();
    this.write(writer);
    return str(writer.getBytes());
  }
}
