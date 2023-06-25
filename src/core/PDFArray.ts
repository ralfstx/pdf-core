import { LEFT_SQUARE_BRACKET, RIGHT_SQUARE_BRACKET, SPACE } from './Chars.js';
import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFArray extends PDFObject {
  #elements: PDFObject[];

  static of(elements: PDFObject[]): PDFArray {
    return new PDFArray(elements);
  }

  constructor(elements?: PDFObject[]) {
    super();
    this.#elements = elements?.slice() ?? [];
  }

  push(element: PDFObject) {
    this.#elements.push(element);
  }

  size(): number {
    return this.#elements.length;
  }

  write(writer: PDFWriter) {
    writer.appendByte(LEFT_SQUARE_BRACKET);
    for (let index = 0, len = this.#elements.length; index < len; index++) {
      if (index > 0) {
        writer.appendByte(SPACE);
      }
      this.#elements[index].write(writer);
    }
    writer.appendByte(RIGHT_SQUARE_BRACKET);
  }
}
