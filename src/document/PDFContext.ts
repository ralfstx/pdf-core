import { PDFObject } from 'src/core/PDFObject.js';

import { PDFRef } from '../core/PDFRef.js';

export class PDFContext {
  #nextObjectNumber = 1;
  #objects: Map<PDFRef, PDFObject> = new Map();

  get size(): number {
    return this.#objects.size;
  }

  objects(): IterableIterator<[PDFRef, PDFObject]> {
    return this.#objects.entries();
  }

  createObject(obj: PDFObject): PDFRef {
    const ref = new PDFRef(this.#nextObjectNumber);
    this.#objects.set(ref, obj);
    this.#nextObjectNumber++;
    return ref;
  }
}
