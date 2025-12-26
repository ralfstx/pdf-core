import { PDFWriter } from './PDFWriter.ts';

/**
 * The base class for all PDF objects.
 */
export abstract class PDFObject {
  abstract write(writer: PDFWriter): void;

  toString() {
    const writer = new PDFWriter();
    this.write(writer);
    return new TextDecoder().decode(writer.getBytes());
  }
}
