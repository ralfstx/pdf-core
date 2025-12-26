import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';

/**
 * Represents a reference to a PDF object, identified by its object number and generation number.
 */
export class PDFRef extends PDFObject {
  /** The object number of the PDF reference. */
  readonly obj: number;
  /** The generation number of the PDF reference. */
  readonly gen: number;

  /**
   * Creates a new PDFRef with the given object number and optional generation number.
   * If the generation number is not provided, it defaults to 0.
   */
  constructor(objNumber: number, genNumber?: number) {
    super();
    if (!Number.isInteger(objNumber) || !(objNumber >= 0)) {
      throw new Error(`Invalid object number: ${objNumber}`);
    }
    if (genNumber !== undefined && (!Number.isInteger(genNumber) || !(genNumber >= 0))) {
      throw new Error(`Invalid generation number: ${genNumber}`);
    }
    this.obj = objNumber;
    this.gen = genNumber ?? 0;
  }

  /**
   * Writes the PDF reference to the given PDFWriter.
   */
  write(writer: PDFWriter) {
    writer.appendString(`${this.obj} ${this.gen} R`);
  }
}
