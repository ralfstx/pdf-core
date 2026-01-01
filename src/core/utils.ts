import { PDFBool } from './pdf-bool.ts';
import { PDFName } from './pdf-name.ts';
import { PDFNull } from './pdf-null.ts';
import { PDFNumber } from './pdf-number.ts';
import type { PDFObject } from './pdf-object.ts';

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

/**
 * Formats a Date object as a PDF date string.
 * PDF date format: D:YYYYMMDDHHmmSSOHH'mm'
 * where O is the timezone offset sign (+, -, or Z).
 */
export function formatPDFDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');

  const offset = date.getTimezoneOffset();
  let tz: string;
  if (offset === 0) {
    tz = 'Z';
  } else {
    const sign = offset > 0 ? '-' : '+';
    const absOffset = Math.abs(offset);
    const tzHours = String(Math.floor(absOffset / 60)).padStart(2, '0');
    const tzMinutes = String(absOffset % 60).padStart(2, '0');
    tz = `${sign}${tzHours}'${tzMinutes}'`;
  }

  return `D:${year}${month}${day}${hours}${minutes}${seconds}${tz}`;
}
