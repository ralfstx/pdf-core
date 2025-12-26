import { SPACE } from './Chars.ts';
import { PDFName } from './PDFName.ts';
import { PDFObject } from './PDFObject.ts';
import { type PDFWriter } from './PDFWriter.ts';
import { toPDFObject } from './utils.ts';

export class PDFDict extends PDFObject {
  private readonly entries: Record<string, PDFObject>;

  static of(object: Record<string, PDFObject | string | number | boolean | null>): PDFDict {
    const dict = new PDFDict();
    for (const [key, value] of Object.entries(object)) {
      dict.set(key, value);
    }
    return dict;
  }

  constructor() {
    super();
    this.entries = {};
  }

  *[Symbol.iterator](): Iterator<[string, PDFObject]> {
    yield* Object.entries(this.entries);
  }

  keys(): string[] {
    return Object.keys(this.entries);
  }

  set(name: PDFName | string, value: PDFObject | string | number | boolean | null) {
    // Convert to PDFName to ensure valid string
    const key = PDFName.of(name).name;
    this.entries[key] = toPDFObject(value);
  }

  get(name: PDFName | string): PDFObject | undefined {
    // Convert to PDFName to ensure valid string
    const key = PDFName.of(name).name;
    return this.entries[key];
  }

  update(name: PDFName | string, updater: (prev: PDFObject | undefined) => PDFObject): PDFObject {
    const prev = this.get(name);
    const updated = updater(prev);
    if (updated !== prev) {
      this.set(name, updated);
    }
    return updated;
  }

  size(): number {
    return Object.keys(this.entries).length;
  }

  write(writer: PDFWriter) {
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
