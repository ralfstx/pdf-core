import { FlateFilter, PDFStream } from '../core/PDFStream.js';
import { PDFOperation } from './PDFOperation.js';

export class PDFContentStream extends PDFStream {
  constructor(compress = false) {
    super(undefined, { filter: compress ? FlateFilter : undefined });
  }

  append(operation: PDFOperation) {
    const content = String(operation) + '\n';

    const bytes = new Uint8Array(content.length);
    for (let idx = 0, len = content.length; idx < len; idx++) {
      bytes[idx] = content.charCodeAt(idx);
    }
    this.appendBytes(bytes);
  }
}
