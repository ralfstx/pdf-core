import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import type { PDFWriter } from '../core/pdf-writer.ts';

/**
 * Type 0: Free entry (deleted object)
 * Type 1: Regular object at a byte offset
 * Type 2: Compressed object inside an object stream
 */
type Entry =
  | { type: 0; ref: PDFRef; nextFree: number }
  | { type: 1; ref: PDFRef; offset: number }
  | { type: 2; ref: PDFRef; streamObjNum: number; index: number };

/**
 * Represents a PDF cross-reference (xref) section, which maps object
 * numbers to their byte offsets in the PDF file or to object streams.
 */
export class PDFXRefSection {
  private readonly entries: Entry[];

  /**
   * Constructs a new PDFXRefSection instance.
   */
  constructor() {
    this.entries = [];
  }

  /**
   * Adds an entry for an object at a byte offset, or a free entry if deleted.
   * For free entries, the offset is used as the "next free object number" field.
   */
  addEntry(ref: PDFRef, offset: number, deleted?: boolean): void {
    if (this.entries.some((e) => e.ref.obj === ref.obj)) {
      throw new Error(`Duplicate entry for object ${ref.obj}`);
    }
    if (deleted) {
      this.entries.push({ type: 0, ref, nextFree: offset });
    } else {
      this.entries.push({ type: 1, ref, offset });
    }
  }

  /**
   * Adds a type 2 entry for an object stored in an object stream.
   * @param ref The reference to the object
   * @param streamObjNum The object number of the containing object stream
   * @param index The index of the object within the object stream
   */
  addObjectStreamEntry(ref: PDFRef, streamObjNum: number, index: number): void {
    if (this.entries.some((e) => e.ref.obj === ref.obj)) {
      throw new Error(`Duplicate entry for object ${ref.obj}`);
    }
    this.entries.push({ type: 2, ref, streamObjNum, index });
  }

  /**
   * Returns true if this section contains any type 2 (object stream) entries.
   */
  hasObjectStreamEntries(): boolean {
    return this.entries.some((e) => e.type === 2);
  }

  /**
   * Writes the xref section as a traditional xref table to the given PDFWriter.
   * Note: Type 2 entries (object stream references) cannot be represented in
   * a traditional xref table - use an xref stream instead.
   */
  write(writer: PDFWriter): void {
    if (this.hasObjectStreamEntries()) {
      throw new Error('Cannot write type 2 entries to traditional xref table; use xref stream');
    }
    writer.appendString('xref\n');
    const sorted = [...this.entries].sort((a, b) => a.ref.obj - b.ref.obj);
    if (sorted.length === 0) {
      writer.appendString('0 0\n');
      return;
    }
    let startIdx = 0;
    let nextObjectNumber = sorted[0].ref.obj;
    for (let idx = 0, len = sorted.length; idx < len; idx++) {
      const entry = sorted[idx];
      if (entry.ref.obj !== nextObjectNumber++) {
        this.writeSubsection(writer, sorted.slice(startIdx, idx));
        startIdx = idx;
        nextObjectNumber = entry.ref.obj + 1;
      }
    }
    this.writeSubsection(writer, sorted.slice(startIdx));
  }

  private writeSubsection(writer: PDFWriter, entries: Entry[]) {
    if (entries.length === 0) return;
    const firstObjectNumber = String(entries[0].ref.obj);
    writer.appendString(`${firstObjectNumber} ${entries.length}\n`);
    for (const entry of entries) {
      if (entry.type === 0) {
        const nextFree = String(entry.nextFree).padStart(10, '0');
        const gen = String(entry.ref.gen).padStart(5, '0');
        writer.appendString(`${nextFree} ${gen} f \n`);
      } else if (entry.type === 1) {
        const offset = String(entry.offset).padStart(10, '0');
        const gen = String(entry.ref.gen).padStart(5, '0');
        writer.appendString(`${offset} ${gen} n \n`);
      }
    }
  }

  /**
   * Writes the xref section as a compressed xref stream (PDF 1.5+).
   * The xref stream combines the cross-reference data and trailer into
   * a single compressed stream object.
   *
   * @param writer The PDFWriter to write to
   * @param lastObjNum The highest object number assigned so far (excluding
   *   the xref stream itself). The xref stream will be assigned the next
   *   object number (`lastObjNum + 1`).
   * @param trailerEntries Additional trailer dictionary entries (Root, Info, ID, etc.)
   * @returns The byte offset where the xref stream was written
   */
  writeAsStream(
    writer: PDFWriter,
    lastObjNum: number,
    trailerEntries: { Root: PDFRef; Info?: PDFRef; ID: PDFArray },
    compress = true,
  ): number {
    const offset = writer.position;
    const xrefObjNum = lastObjNum + 1;

    // Include the xref stream's own entry without mutating this.entries
    const xrefEntry: Entry = { type: 1, ref: PDFRef.of(xrefObjNum), offset };
    const sorted = [...this.entries, xrefEntry].sort((a, b) => a.ref.obj - b.ref.obj);

    // Build the binary xref stream data, field widths, and /Index array
    const { w, binaryData, indexArray } = this.buildXRefStreamData(sorted);

    // Build the xref stream dictionary (includes trailer entries)
    const dict = PDFDict.of({
      Type: PDFName.of('XRef'),
      Size: PDFNumber.of(xrefObjNum + 1),
      W: PDFArray.of(w.map((n) => PDFNumber.of(n))),
      ...(indexArray && { Index: PDFArray.of(indexArray) }),
      Root: trailerEntries.Root,
      ...(trailerEntries.Info && { Info: trailerEntries.Info }),
      ID: trailerEntries.ID,
    });

    // Write the xref stream object
    writer.appendString(`${xrefObjNum} 0 obj\n`);
    const stream = compress ? PDFStream.compressed(binaryData, dict) : PDFStream.of(binaryData, dict);
    stream.write(writer);
    writer.appendString('endobj\n');

    return offset;
  }

  /**
   * Builds the binary xref stream data, calculates field widths, and
   * computes the /Index array if entries are non-contiguous or don't
   * start at 0.
   */
  private buildXRefStreamData(sorted: Entry[]): {
    w: [number, number, number];
    binaryData: Uint8Array;
    indexArray: number[] | undefined;
  } {
    // Determine the maximum values for each field to calculate byte widths
    let maxField1 = 0;
    let maxField2 = 0;

    for (const entry of sorted) {
      if (entry.type === 0) {
        maxField1 = Math.max(maxField1, entry.nextFree);
        maxField2 = Math.max(maxField2, entry.ref.gen);
      } else if (entry.type === 1) {
        maxField1 = Math.max(maxField1, entry.offset);
        maxField2 = Math.max(maxField2, entry.ref.gen);
      } else if (entry.type === 2) {
        maxField1 = Math.max(maxField1, entry.streamObjNum);
        maxField2 = Math.max(maxField2, entry.index);
      }
    }

    // Calculate byte widths (minimum bytes needed to represent max value)
    const w1 = bytesNeeded(maxField1);
    const w2 = bytesNeeded(maxField2);
    const w: [number, number, number] = [1, w1, w2]; // type is always 1 byte

    // Build the binary data
    const entrySize = w[0] + w[1] + w[2];
    const binaryData = new Uint8Array(sorted.length * entrySize);
    let pos = 0;

    for (const entry of sorted) {
      // Write type field (1 byte)
      binaryData[pos++] = entry.type;

      // Write field 1
      if (entry.type === 0) {
        writeInt(binaryData, pos, entry.nextFree, w1);
      } else if (entry.type === 1) {
        writeInt(binaryData, pos, entry.offset, w1);
      } else {
        writeInt(binaryData, pos, entry.streamObjNum, w1);
      }
      pos += w1;

      // Write field 2
      if (entry.type === 2) {
        writeInt(binaryData, pos, entry.index, w2);
      } else {
        writeInt(binaryData, pos, entry.ref.gen, w2);
      }
      pos += w2;
    }

    // Build the /Index array describing subsections.
    const indexArray = buildIndexArray(sorted);

    return { w, binaryData, indexArray };
  }
}

/**
 * Builds a /Index array if the sorted entries are non-contiguous or
 * don't start at 0. Returns undefined when the default [0 Size] applies.
 */
function buildIndexArray(sorted: readonly Entry[]): number[] | undefined {
  if (sorted.length === 0) return undefined;
  const subsections: Array<[number, number]> = [];
  let start = sorted[0].ref.obj;
  let count = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].ref.obj === start + count) {
      count++;
    } else {
      subsections.push([start, count]);
      start = sorted[i].ref.obj;
      count = 1;
    }
  }
  subsections.push([start, count]);
  // If there's only one subsection and it starts at 0 and covers all
  // entries, /Index can be omitted (default applies)
  if (subsections.length === 1 && subsections[0][0] === 0 && subsections[0][1] === sorted.length) {
    return undefined;
  }
  return subsections.flatMap(([s, c]) => [s, c]);
}

/**
 * Calculate the minimum number of bytes needed to represent a value.
 */
function bytesNeeded(value: number): number {
  if (value === 0) return 1;
  let bytes = 0;
  let remaining = value;
  while (remaining > 0) {
    bytes++;
    remaining = Math.floor(remaining / 256);
  }
  return bytes;
}

/**
 * Write an integer as big-endian bytes.
 */
function writeInt(buffer: Uint8Array, offset: number, value: number, width: number): void {
  let remaining = value;
  for (let i = width - 1; i >= 0; i--) {
    buffer[offset + i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
}
