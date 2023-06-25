import { str } from '../util.js';
import { PDFWriter } from './PDFWriter.js';

export abstract class PDFObject {
  abstract write(writer: PDFWriter): void;

  toString() {
    const writer = new PDFWriter();
    this.write(writer);
    return str(writer.getBytes());
  }
}
