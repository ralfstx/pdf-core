import { LEFT_SQUARE_BRACKET, LF, RIGHT_SQUARE_BRACKET, SPACE } from './chars.ts';
import { PDFObject } from './pdf-object.ts';
import type { PDFWriter } from './pdf-writer.ts';
import { toPDFObject } from './utils.ts';

/**
 * Represents a PDF array object, which is an ordered collection of PDF objects.
 */
export class PDFArray extends PDFObject {
  private readonly elements: PDFObject[];

  /**
   * Creates a PDFArray from an array of PDFObjects or primitive values.
   */
  static of(elements: readonly (PDFObject | string | number | boolean | null)[]): PDFArray {
    return new PDFArray(elements.map((element) => toPDFObject(element)));
  }

  /**
   * Creates a new empty PDFArray instance.
   */
  constructor(elements?: readonly PDFObject[]) {
    super();
    this.elements = elements?.slice() ?? [];
  }

  *[Symbol.iterator](): Iterator<PDFObject> {
    yield* this.elements;
  }

  /**
   * Returns the element at the specified index, or undefined if out of bounds.
   */
  at(index: number): PDFObject | undefined {
    return this.elements.at(index);
  }

  /**
   * Adds one or more elements to the end of the array.
   */
  push(...elements: (PDFObject | string | number | boolean | null)[]): void {
    this.elements.push(...elements.map((element) => toPDFObject(element)));
  }

  /**
   * Returns the number of elements in the array.
   */
  size(): number {
    return this.elements.length;
  }

  /**
   * Writes the PDF array to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    writer.appendByte(LEFT_SQUARE_BRACKET);
    for (let index = 0, len = this.elements.length; index < len; index++) {
      if (index > 0) {
        if (writer.column > 72) {
          writer.appendByte(LF);
        }
        writer.appendByte(SPACE);
      }
      this.elements[index].write(writer);
    }
    writer.appendByte(RIGHT_SQUARE_BRACKET);
  }
}
