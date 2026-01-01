import { PDFObject } from './pdf-object.ts';
import type { PDFWriter } from './pdf-writer.ts';

/**
 * Represents a reference to a PDF object, identified by its object
 * number and generation number. Use `PDFRef.of()` method to create
 * instances, which ensures reference equality for the same
 * object/generation number combination.
 */
export class PDFRef extends PDFObject {
  static #cache = new Map<string, PDFRef>();

  /**
   * Creates or returns a cached PDFRef with the given object number and
   * optional generation number. This ensures that `PDFRef.of(1, 0) ===
   * PDFRef.of(1, 0)` is always true.
   */
  static of(objNumber: number, genNumber: number = 0): PDFRef {
    const key = `${objNumber} ${genNumber}`;
    let ref = PDFRef.#cache.get(key);
    if (!ref) {
      ref = new PDFRef(objNumber, genNumber);
      PDFRef.#cache.set(key, ref);
    }
    return ref;
  }

  /** The object number of the PDF reference. */
  readonly obj: number;
  /** The generation number of the PDF reference. */
  readonly gen: number;

  private constructor(objNumber: number, genNumber?: number) {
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
  write(writer: PDFWriter): void {
    writer.appendString(`${this.obj} ${this.gen} R`);
  }
}
