import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { computeHash } from '../core/utils.ts';
import type { ContentStream } from './content-stream.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFResource } from './pdf-resource.ts';
import { ResourceTable } from './resource-table.ts';

/**
 * Options for creating a form XObject.
 */
export type FormXObjectOptions = {
  /**
   * The bounding box `[x0, y0, x1, y1]` of the form in form space.
   * Content outside of this box is clipped.
   */
  bbox: [number, number, number, number];

  /**
   * The form matrix, specified as six numbers that map form space to
   * the coordinate system in effect when the form is drawn. Defaults to
   * the identity matrix.
   */
  matrix?: [number, number, number, number, number, number];

  /**
   * The content stream that describes the form's content. The content
   * is serialized when the document is written; later modifications of
   * a content stream that has already been written are not supported.
   */
  contentStream: ContentStream;
};

/**
 * Represents a form XObject, a self-contained piece of content that can
 * be drawn onto pages (or into other form XObjects) any number of times
 * with `drawXObject()`. The content is stored only once in the PDF.
 *
 * See PDF 1.7, Section 4.9
 */
export class PDFFormXObject extends PDFResource {
  private readonly _bbox: readonly [number, number, number, number];
  private readonly _matrix?: readonly [number, number, number, number, number, number];
  private readonly _contentStream: ContentStream;
  private _serialized?: { bytes: Uint8Array; resourceTable: ResourceTable };
  private _key?: string;
  private _serializing = false;
  private _registering = false;

  constructor(options: FormXObjectOptions) {
    super();
    // Copy bbox and matrix to prevent external mutation from
    // invalidating the key
    this._bbox = [...options.bbox];
    this._matrix = options.matrix ? [...options.matrix] : undefined;
    this._contentStream = options.contentStream;
  }

  /**
   * A unique key that identifies the form XObject, derived from the
   * bounding box, the matrix, the serialized content, and the keys of
   * all referenced resources. The content stream is serialized on first
   * access.
   */
  override get key(): string {
    if (this._key === undefined) {
      const { bytes, resourceTable } = this.serialize();
      const contentHash = computeHash(bytes);
      const matrix = this._matrix ? JSON.stringify(this._matrix) : '';
      this._key = `form:${JSON.stringify(this._bbox)}:${matrix}:${contentHash}:${resourceTable.resourceKeys().join(',')}`;
    }
    return this._key;
  }

  override register(context: PDFContext): PDFRef {
    if (this._registering) {
      throw new Error('Form XObject must not reference itself');
    }
    this._registering = true;
    try {
      const { bytes, resourceTable } = this.serialize();

      const dict = PDFDict.of({
        Type: 'XObject',
        Subtype: 'Form',
        BBox: PDFArray.of(this._bbox),
      });
      if (this._matrix) {
        dict.set('Matrix', PDFArray.of(this._matrix));
      }

      const resourcesDict = new PDFDict();
      resourceTable.fillResourcesDict(resourcesDict, context);
      if (resourcesDict.size() > 0) {
        dict.set('Resources', resourcesDict);
      }

      const stream = PDFStream.compressed(bytes, dict);
      return context.addObject(stream);
    } finally {
      this._registering = false;
    }
  }

  private serialize(): { bytes: Uint8Array; resourceTable: ResourceTable } {
    if (!this._serialized) {
      // Naming a form operand reads its key, which serializes that
      // form. For a self-referencing form, this recurses back here.
      if (this._serializing) {
        throw new Error('Form XObject must not reference itself');
      }
      this._serializing = true;
      try {
        const resourceTable = new ResourceTable();
        const bytes = resourceTable.serializeContentStream(this._contentStream);
        this._serialized = { bytes, resourceTable };
      } finally {
        this._serializing = false;
      }
    }
    return this._serialized;
  }
}
