import { vi } from 'vitest';

import { PDFRef } from './core/pdf-ref.ts';
import { PDFString } from './core/pdf-string.ts';
import { PDFFont } from './font/pdf-font.ts';

export class MockFont extends PDFFont {
  readonly key: string;
  register = vi.fn(() => PDFRef.of(1));
  encodeText = vi.fn((text: string) => PDFString.of(text));

  constructor(key: string) {
    super();
    this.key = key;
  }
}
