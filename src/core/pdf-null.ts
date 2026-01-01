import { PDFObject } from './pdf-object.ts';
import type { PDFWriter } from './pdf-writer.ts';

/**
 * Represents the PDF null object. Use the singleton instance `PDFNull.Null`.
 */
export class PDFNull extends PDFObject {
  /**
   * Represents the singleton instance of PDFNull.
   */
  static readonly Null = new PDFNull();

  private constructor() {
    super();
  }

  /**
   * Writes the PDF null object to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    writer.appendString('null');
  }
}
