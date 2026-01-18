import { vi } from 'vitest';

import { PDFRef } from './core/pdf-ref.ts';
import type { FontStyle } from './font/pdf-font.ts';
import { PDFFont } from './font/pdf-font.ts';

export class MockFont extends PDFFont {
  override readonly key: string;
  override readonly fontName: string;
  override readonly familyName: string;
  override readonly style: FontStyle;
  override readonly weight: number;
  override readonly ascent: number;
  override readonly descent: number;
  override readonly lineGap: number;

  override register = vi.fn(() => PDFRef.of(1));
  override shapeText = vi.fn(() => []);

  constructor(key: string) {
    super();
    this.key = key;
    this.fontName = 'MockFont';
    this.familyName = 'MockFamily';
    this.style = 'normal';
    this.weight = 400;
    this.ascent = 800;
    this.descent = -200;
    this.lineGap = 0;
  }
}
