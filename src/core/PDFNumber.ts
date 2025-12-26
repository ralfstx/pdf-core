import { PDFObject } from './PDFObject.ts';
import type { PDFWriter } from './PDFWriter.ts';

/**
 * Represents a PDF number object. Numbers in PDF can be integers or real numbers.
 */
export class PDFNumber extends PDFObject {
  /** The numeric value of the PDFNumber. */
  readonly number: number;

  /**
   * Creates a PDFNumber from a given finite number.
   * The number must be in the range of a 32-bit signed integer.
   */
  static of(value: number): PDFNumber {
    return new PDFNumber(value);
  }

  /**
   * Creates a PDFNumber from a given finite number.
   * The number must be in the range of a 32-bit signed integer.
   */
  constructor(value: number) {
    super();
    if (!isFinite(value)) {
      throw new Error('PDFNumber must be a finite number');
    }
    if (!(value >= -2_147_483_648 && value <= 2_147_483_647)) {
      throw new Error('PDFNumber out of range');
    }
    this.number = value;
  }

  /**
   * Writes the PDF number to the given PDFWriter.
   */
  write(writer: PDFWriter): void {
    const string = formatNumber(this.number);
    writer.appendString(string);
  }
}

/**
 * Formats a number for PDF output, balancing precision and file size.
 *
 * PDF does not support exponential notation, so we must use fixed decimal
 * format. Short representations (≤12 chars) are kept as-is. Longer ones are
 * limited to 8 significant digits to avoid verbose output from calculations.
 */
function formatNumber(value: number): string {
  const raw = String(value);
  // Handle exponential notation - PDF requires fixed decimal format
  if (raw.includes('e')) {
    return toFixedDecimal(value);
  }
  // Keep short representations as-is
  if (raw.length <= 12) return raw;
  // Limit precision for long numbers and clean up trailing zeros
  return toFixedDecimal(value);
}

/**
 * Converts a number to fixed decimal notation with up to 8 significant digits.
 */
function toFixedDecimal(value: number): string {
  if (value === 0) return '0';
  // Calculate decimal places needed for 8 significant digits
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.max(0, 7 - magnitude);
  return value.toFixed(decimals).replace(/\.?0+$/, ''); // remove trailing zeros and optional decimal point
}
