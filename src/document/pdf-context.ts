import type { PDFObject } from '../core/pdf-object.ts';
import { PDFRef } from '../core/pdf-ref.ts';

/**
 * Represents the context of a PDF document, managing the collection
 * of PDF objects and their references.
 */
export class PDFContext {
  #nextObjectNumber = 1;
  private _objects: Map<PDFRef, PDFObject> = new Map();

  /**
   * Returns an iterator over the PDF objects in the context.
   */
  *objects(): IterableIterator<[PDFRef, PDFObject]> {
    yield* this._objects.entries();
  }

  /** Returns the number of objects in the context. */
  get size(): number {
    return this._objects.size;
  }

  /**
   * Returns the PDF object associated with the given PDFRef, or
   * `undefined` if it does not exist.
   */
  getObject(ref: PDFRef): PDFObject | undefined {
    return this._objects.get(ref);
  }

  /**
   * Adds a PDF object to the context and returns its assigned PDFRef.
   */
  addObject(obj: PDFObject): PDFRef {
    const ref = PDFRef.of(this.#nextObjectNumber);
    this._objects.set(ref, obj);
    this.#nextObjectNumber++;
    return ref;
  }
}
