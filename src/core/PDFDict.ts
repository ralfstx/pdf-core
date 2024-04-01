import { SPACE } from './Chars.ts';
import { PDFName } from './PDFName.ts';
import { PDFObject } from './PDFObject.ts';
import { PDFWriter } from './PDFWriter.ts';
import { toPDFObject } from './utils.ts';

export class PDFDict extends PDFObject {
  #map: Map<string, PDFObject>;

  static of(object: Record<string, PDFObject | string | number | boolean>): PDFDict {
    const dict = new PDFDict();
    for (const [key, value] of Object.entries(object)) {
      dict.set(key, value);
    }
    return dict;
  }

  constructor(entries?: Map<PDFName | string, PDFObject>) {
    super();
    this.#map = new Map();
    if (entries) {
      for (const [key, value] of entries.entries()) {
        this.set(key, value);
      }
    }
  }

  set(name: PDFName | string, value: PDFObject | string | number | boolean) {
    // Convert to PDFName to ensure valid string
    this.#map.set(PDFName.of(name).name, toPDFObject(value));
  }

  get(name: PDFName | string): PDFObject | undefined {
    // Convert to PDFName to ensure valid string
    return this.#map.get(PDFName.of(name).name);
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
    return this.#map.size;
  }

  write(writer: PDFWriter) {
    writer.appendString('<<\n');
    writer.indent();
    for (const [name, value] of this.#map.entries()) {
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
