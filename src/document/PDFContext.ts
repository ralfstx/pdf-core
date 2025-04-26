import { type PDFObject } from 'src/core/PDFObject.ts';
import { PDFRef } from 'src/core/PDFRef.ts';

export class PDFContext {
  #nextObjectNumber = 1;
  #objects: Map<PDFRef, PDFObject> = new Map();

  get size(): number {
    return this.#objects.size;
  }

  objects(): IterableIterator<[PDFRef, PDFObject]> {
    return this.#objects.entries();
  }

  addObject(obj: PDFObject): PDFRef {
    const ref = new PDFRef(this.#nextObjectNumber);
    this.#objects.set(ref, obj);
    this.#nextObjectNumber++;
    return ref;
  }
}
