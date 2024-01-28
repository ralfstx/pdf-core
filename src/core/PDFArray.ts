import { LEFT_SQUARE_BRACKET, LF, RIGHT_SQUARE_BRACKET, SPACE } from './Chars.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFObject } from './PDFObject.ts';
import { PDFWriter } from './PDFWriter.ts';

export class PDFArray extends PDFObject {
  #elements: PDFObject[];

  static of(elements: (PDFObject | string | number)[]): PDFArray {
    const array = new PDFArray();
    for (let idx = 0, len = elements.length; idx < len; idx++) {
      const element = elements[idx];
      array.push(element);
    }
    return array;
  }

  constructor(elements?: PDFObject[]) {
    super();
    this.#elements = elements?.slice() ?? [];
  }

  push(element: PDFObject | string | number) {
    if (typeof element === 'string') {
      this.#elements.push(PDFName.of(element));
    } else if (typeof element === 'number') {
      this.#elements.push(PDFNumber.of(element));
    } else {
      this.#elements.push(element);
    }
  }

  size(): number {
    return this.#elements.length;
  }

  write(writer: PDFWriter) {
    writer.appendByte(LEFT_SQUARE_BRACKET);
    for (let index = 0, len = this.#elements.length; index < len; index++) {
      if (index > 0) {
        if (writer.column > 72) {
          writer.appendByte(LF);
        }
        writer.appendByte(SPACE);
      }
      this.#elements[index].write(writer);
    }
    writer.appendByte(RIGHT_SQUARE_BRACKET);
  }
}
