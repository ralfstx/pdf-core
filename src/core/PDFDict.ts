import { SPACE } from './Chars.ts';
import { PDFName } from './PDFName.ts';
import { PDFObject } from './PDFObject.ts';
import type { PDFWriter } from './PDFWriter.ts';
import { toPDFObject } from './utils.ts';

/**
 * Represents a PDF dictionary object, which is a collection of
 * key-value pairs.
 */
export class PDFDict extends PDFObject {
  private readonly entries: Record<string, PDFObject>;

  /**
   * Creates a PDFDict from a given object mapping strings to PDFObjects
   * or primitive values. Undefined values are skipped.
   */
  static of(object: Record<string, PDFObject | string | number | boolean | null | undefined>): PDFDict {
    const dict = new PDFDict();
    for (const [key, value] of Object.entries(object)) {
      if (value !== undefined) {
        dict.set(key, value);
      }
    }
    return dict;
  }

  /**
   * Creates an empty PDFDict.
   */
  constructor() {
    super();
    this.entries = {};
  }

  *[Symbol.iterator](): Iterator<[string, PDFObject]> {
    yield* Object.entries(this.entries);
  }

  /**
   * Returns an array of the dictionary's keys.
   */
  keys(): string[] {
    return Object.keys(this.entries);
  }

  /**
   * Sets a key-value pair in the dictionary.
   */
  set(name: PDFName | string, value: PDFObject | string | number | boolean | null): void {
    // Convert to PDFName to ensure valid string
    const key = PDFName.of(name).name;
    this.entries[key] = toPDFObject(value);
  }

  /**
   * Gets the value for a given key in the dictionary, or `undefined` if
   * the key does not exist.
   */
  get(name: PDFName | string): PDFObject | undefined {
    // Convert to PDFName to ensure valid string
    const key = PDFName.of(name).name;
    return this.entries[key];
  }

  /**
   * Updates the value for a given key using the provided updater function.
   * If the updater returns a different value, the dictionary is updated.
   * Returns the updated value.
   */
  update(name: PDFName | string, updater: (prev: PDFObject | undefined) => PDFObject): PDFObject {
    const prev = this.get(name);
    const updated = updater(prev);
    if (updated !== prev) {
      this.set(name, updated);
    }
    return updated;
  }

  /**
   * Returns the number of entries in the dictionary.
   */
  size(): number {
    return Object.keys(this.entries).length;
  }

  /**
   * Writes the PDF dictionary to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    writer.appendString('<<\n');
    writer.indent();
    for (const [name, value] of Object.entries(this.entries)) {
      writer.appendIndent();
      PDFName.of(name).write(writer);
      writer.appendByte(SPACE);
      value.write(writer);
      writer.ensureNewLine();
    }
    writer.unindent();
    writer.appendIndent();
    writer.appendString('>>\n');
  }
}
