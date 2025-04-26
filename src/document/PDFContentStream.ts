import { FlateDecodeFilter, PDFStream } from 'src/core/PDFStream.ts';

import { type PDFOperation } from './PDFOperation.ts';

export class PDFContentStream extends PDFStream {
  constructor(opts?: { compress?: boolean }) {
    super(undefined, { filter: opts?.compress ? new FlateDecodeFilter() : undefined });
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
