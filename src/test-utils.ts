import { vi } from 'vitest';

import { PDFRef } from './core/pdf-ref.ts';
import { PDFFont } from './font/pdf-font.ts';

export class MockFont extends PDFFont {
  override readonly key: string;
  override readonly ascent: number;
  override readonly descent: number;
  override readonly lineGap: number;

  override register = vi.fn(() => PDFRef.of(1));
  override shapeText = vi.fn(() => []);

  constructor(key: string) {
    super();
    this.key = key;
    this.ascent = 800;
    this.descent = -200;
    this.lineGap = 0;
  }
}
