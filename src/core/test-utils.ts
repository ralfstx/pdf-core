import type { PDFObject } from './pdf-object.ts';
import { PDFWriter } from './pdf-writer.ts';

export function write(obj: PDFObject): string {
  const writer = new PDFWriter();
  obj.write(writer);
  return new TextDecoder().decode(writer.getBytes());
}
