import type { PDFObject } from '../core/pdf-object.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import type { PDFResource } from './pdf-resource.ts';

/**
 * Represents the context of a PDF document, managing the collection
 * of PDF objects and their references.
 */
export class PDFContext {
  #nextObjectNumber = 1;
  private _objects: Map<PDFRef, PDFObject> = new Map();
  private _registeredResources: Map<string, PDFRef> = new Map();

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

  /**
   * Registers a resource, calling `resource.register()` only the
   * first time a resource with a given key is seen. Returns the
   * cached reference on subsequent calls with the same key.
   */
  registerResource(resource: PDFResource): PDFRef {
    let ref = this._registeredResources.get(resource.key);
    if (!ref) {
      ref = resource.register(this);
      this._registeredResources.set(resource.key, ref);
    }
    return ref;
  }
}
