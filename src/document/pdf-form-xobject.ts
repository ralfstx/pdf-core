import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { computeHash } from '../core/utils.ts';
import type { ColorSpace } from './colors.ts';
import { colorSpaceKey } from './colors.ts';
import type { ContentStream } from './content-stream.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFResource } from './pdf-resource.ts';
import { ResourceTable } from './resource-table.ts';

/**
 * Options that turn a form XObject into a transparency group.
 *
 * See PDF 1.7, Section 7.3.6
 */
export type TransparencyGroupOptions = {
  /**
   * Whether the group is isolated, i.e. composited against a fully
   * transparent initial backdrop instead of the backdrop it is drawn
   * onto. Defaults to `false`. Some viewers treat every group as
   * isolated.
   *
   * PDF key: `I`
   */
  isolated?: boolean;

  /**
   * Whether the group is a knockout group, in which each element
   * composites with the group's initial backdrop rather than with the
   * elements painted before it. Defaults to `false`. Not all viewers
   * implement knockout groups; those that don't composite the elements
   * normally.
   *
   * PDF key: `K`
   */
  knockout?: boolean;

  /**
   * The color space in which the group's contents are composited.
   * Required for a group that is used as a luminosity soft mask.
   *
   * PDF key: `CS`
   */
  colorSpace?: ColorSpace;
};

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

  /**
   * Makes the form a transparency group, so that its contents are
   * composited as a single unit. This allows applying an opacity or a
   * blend mode to the group as a whole, and it is a prerequisite for
   * using the form as a soft mask.
   */
  group?: TransparencyGroupOptions;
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
  private readonly _group?: TransparencyGroupOptions;
  private _serialized?: { bytes: Uint8Array; resourceTable: ResourceTable };
  private _key?: string;
  private _serializing = false;
  private _registering = false;

  constructor(options: FormXObjectOptions) {
    super();
    // Copy bbox, matrix, and group to prevent external mutation from
    // invalidating the key
    this._bbox = [...options.bbox];
    this._matrix = options.matrix ? [...options.matrix] : undefined;
    this._group = options.group ? { ...options.group } : undefined;
    this._contentStream = options.contentStream;
  }

  /**
   * The transparency group attributes of this form, or `undefined` if
   * the form is not a transparency group.
   */
  get group(): Readonly<TransparencyGroupOptions> | undefined {
    return this._group;
  }

  /**
   * A unique key that identifies the form XObject, derived from the
   * bounding box, the matrix, the group attributes, the serialized
   * content, and the keys of all referenced resources. The content
   * stream is serialized on first access.
   */
  override get key(): string {
    if (this._key === undefined) {
      const { bytes, resourceTable } = this.serialize();
      const contentHash = computeHash(bytes);
      const matrix = this._matrix ? JSON.stringify(this._matrix) : '';
      const group = this._group ? groupKey(this._group) : '';
      this._key = `form:${JSON.stringify(this._bbox)}:${matrix}:${group}:${contentHash}:${resourceTable.resourceKeys().join(',')}`;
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
      if (this._group) {
        dict.set('Group', buildGroupDict(this._group, context));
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

function groupKey(group: TransparencyGroupOptions): string {
  const colorSpace = group.colorSpace ? colorSpaceKey(group.colorSpace) : '';
  return `${group.isolated ? 'I' : ''}${group.knockout ? 'K' : ''}-${colorSpace}`;
}

function buildGroupDict(group: TransparencyGroupOptions, context: PDFContext): PDFDict {
  const dict = PDFDict.of({ Type: 'Group', S: 'Transparency' });
  if (group.isolated !== undefined) {
    dict.set('I', group.isolated);
  }
  if (group.knockout !== undefined) {
    dict.set('K', group.knockout);
  }
  if (group.colorSpace !== undefined) {
    // register() returns a ref to the [/ICCBased <stream-ref>] array
    const colorSpace =
      typeof group.colorSpace === 'string' ? group.colorSpace : context.registerResource(group.colorSpace);
    dict.set('CS', colorSpace);
  }
  return dict;
}
