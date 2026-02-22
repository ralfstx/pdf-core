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
  assertValidDate(date);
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

/**
 * Formats a Date object as an ISO 8601 date string for use in XMP metadata.
 * Format: YYYY-MM-DDThh:mm:ss+HH:MM (or Z for UTC).
 */
export function formatISO8601Date(date: Date): string {
  assertValidDate(date);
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
    tz = `${sign}${tzHours}:${tzMinutes}`;
  }

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${tz}`;
}

function assertValidDate(date: Date): void {
  if (isNaN(date.getTime())) {
    throw new Error('Invalid Date');
  }
}

/**
 * Computes a hash of the data for deduplication using the djb2
 * algorithm by Daniel J. Bernstein.
 */
export function computeHash(data: Uint8Array): string {
  // 5381 is a prime that empirically produces good distribution.
  let hash = 5381;
  for (let i = 0; i < data.length; i++) {
    hash = ((hash << 5) + hash + data[i]) | 0;
  }
  // Convert to unsigned 32-bit and pad to 8 hex chars
  return (hash >>> 0).toString(16).padStart(8, '0');
}
