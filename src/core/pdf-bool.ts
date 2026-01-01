import { PDFObject } from './pdf-object.ts';
import type { PDFWriter } from './pdf-writer.ts';

/**
 * Represents a PDF boolean object, which can be either `true` or `false`.
 * Use the singleton instances `PDFBool.True` and `PDFBool.False` or the
 * static method `PDFBool.of()` to obtain PDFBool objects.
 */
export class PDFBool extends PDFObject {
  /** The boolean value of the PDFBool. */
  readonly value: boolean;

  /**
   * Represents the PDF boolean value `true`.
   */
  static readonly True = new PDFBool(true);

  /**
   * Represents the PDF boolean value `false`.
   */
  static readonly False = new PDFBool(false);

  /**
   * Returns the PDFBool for the given boolean value.
   */
  static of(value: boolean): PDFBool {
    return value ? PDFBool.True : PDFBool.False;
  }

  private constructor(value: boolean) {
    super();
    this.value = value;
  }

  /**
   * Writes the PDF boolean to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    writer.appendString(this.value ? 'true' : 'false');
  }
}
