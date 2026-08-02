import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PDFEmbeddedFont } from './pdf-embedded-font.ts';

async function loadFont(...path: string[]): Promise<PDFEmbeddedFont> {
  return new PDFEmbeddedFont(await readFile(join('fonts', ...path)));
}

describe('PDFEmbeddedFont', () => {
  describe('familyName', () => {
    it('returns the legacy family name when there is no typographic family name', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      expect(font.familyName).toBe('Gentium');
    });

    it('prefers the typographic family name over the legacy family name', async () => {
      // OpenSans-Light reports the legacy family "Open Sans Light" and the typographic
      // family "Open Sans"
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');

      expect(font.familyName).toBe('Open Sans');
    });
  });

  describe('weight', () => {
    it('returns the weight from the OS/2 table', async () => {
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');

      expect(font.weight).toBe(300);
    });
  });

  describe('style', () => {
    it('returns normal for an upright font', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      expect(font.style).toBe('normal');
    });

    it('returns italic for an italic font', async () => {
      const font = await loadFont('gentium', 'Gentium-Italic.ttf');

      expect(font.style).toBe('italic');
    });
  });
});
