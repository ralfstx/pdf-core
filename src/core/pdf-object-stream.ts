import { PDFDict } from './pdf-dict.ts';
import { PDFName } from './pdf-name.ts';
import { PDFNumber } from './pdf-number.ts';
import { PDFObject } from './pdf-object.ts';
import type { PDFRef } from './pdf-ref.ts';
import { PDFStream } from './pdf-stream.ts';
import { PDFWriter } from './pdf-writer.ts';

/**
 * Entry representing an object to be stored in an object stream.
 */
export type ObjectStreamEntry = {
  /** The object reference (object number and generation). */
  readonly ref: PDFRef;
  /** The PDF object to store. */
  readonly object: PDFObject;
};

/**
 * Represents a PDF object stream (`ObjStm`), which packs multiple
 * non-stream objects into a single compressed stream. This reduces file
 * size by eliminating per-object overhead and applying compression
 * across objects.
 *
 * Object streams were introduced in PDF 1.5.
 */
export class PDFObjectStream extends PDFObject {
  private readonly entries: ObjectStreamEntry[];
  private readonly compress: boolean;

  private constructor(entries: readonly ObjectStreamEntry[], compress: boolean) {
    super();
    this.entries = entries.slice();
    this.compress = compress;
  }

  /**
   * Creates a new object stream from the given entries.
   * All entries must have generation number 0.
   */
  static of(entries: readonly ObjectStreamEntry[], compress = true): PDFObjectStream {
    for (const entry of entries) {
      if (entry.ref.gen !== 0) {
        throw new Error('Object streams can only contain objects with generation 0');
      }
    }
    return new PDFObjectStream(entries, compress);
  }

  /**
   * Returns the object numbers stored in this object stream, in order.
   */
  get objectNumbers(): number[] {
    return this.entries.map((e) => e.ref.obj);
  }

  /**
   * Writes the object stream to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    // First, serialize all objects and get their byte offsets
    const objectsWriter = new PDFWriter();
    const offsets: number[] = [];

    for (const entry of this.entries) {
      offsets.push(objectsWriter.position);
      entry.object.write(objectsWriter);
    }

    const objectsBytes = objectsWriter.getBytes();

    // Build the index: "objNum1 offset1 objNum2 offset2 ..."
    const indexParts: string[] = [];
    for (let i = 0; i < this.entries.length; i++) {
      indexParts.push(`${this.entries[i].ref.obj} ${offsets[i]}`);
    }
    const indexString = indexParts.join(' ');
    const indexBytes = new TextEncoder().encode(indexString);

    // Concatenate index + objects
    const content = new Uint8Array(indexBytes.length + objectsBytes.length);
    content.set(indexBytes, 0);
    content.set(objectsBytes, indexBytes.length);

    // Build the stream dictionary with ObjStm-specific entries
    const dict = PDFDict.of({
      Type: PDFName.of('ObjStm'),
      N: PDFNumber.of(this.entries.length),
      First: PDFNumber.of(indexBytes.length),
    });

    // Delegate compression and serialization to PDFStream
    const stream = this.compress ? PDFStream.compressed(content, dict) : PDFStream.of(content, dict);
    stream.write(writer);
  }
}
