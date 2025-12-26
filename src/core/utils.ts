import { PDFBool } from './PDFBool.ts';
import { PDFName } from './PDFName.ts';
import { PDFNull } from './PDFNull.ts';
import { PDFNumber } from './PDFNumber.ts';
import type { PDFObject } from './PDFObject.ts';

/**
 * Converts a primitive value to its corresponding PDFObject representation.
 */
export function toPDFObject(value: PDFObject | string | number | boolean | null): PDFObject {
  if (typeof value === 'string') return PDFName.of(value);
  if (typeof value === 'number') return PDFNumber.of(value);
  if (typeof value === 'boolean') return PDFBool.of(value);
  if (value === null) return PDFNull.Null;
  return value;
}
