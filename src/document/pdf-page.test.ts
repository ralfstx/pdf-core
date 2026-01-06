import { describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import type { PDFFont } from '../font/pdf-font.ts';
import { PDFInstruction } from './pdf-instruction.ts';
import { PDFPage } from './pdf-page.ts';

describe('PDFPage', () => {
  describe('constructor', () => {
    it('sets width and height', () => {
      const page = new PDFPage(200, 300);

      expect(page.width).toBe(200);
      expect(page.height).toBe(300);
    });

    it('initializes pageDict', () => {
      const page = new PDFPage(200, 300);

      expect(page.pageDict).toEqual(
        PDFDict.of({
          Type: 'Page',
          Resources: new PDFDict(),
          MediaBox: PDFArray.of([0, 0, 200, 300]),
        }),
      );
    });
  });

  describe('addInstructions', () => {
    it('appends single instructions', () => {
      const page = new PDFPage(200, 300);

      page.addInstructions(new PDFInstruction('foo'));
      page.addInstructions(new PDFInstruction('bar', 23, true));

      expect(page.content).toEqual([new PDFInstruction('foo'), new PDFInstruction('bar', 23, true)]);
    });

    it('appends multiple instructions at once', () => {
      const page = new PDFPage(200, 300);

      page.addInstructions(new PDFInstruction('foo'), new PDFInstruction('bar', 23, true));

      expect(page.content).toEqual([new PDFInstruction('foo'), new PDFInstruction('bar', 23, true)]);
    });

    it('appends no instructions when none are provided', () => {
      const page = new PDFPage(200, 300);

      page.addInstructions();

      expect(page.content).toEqual([]);
    });
  });

  describe('addFont', () => {
    it('returns a unique name for the font', () => {
      const page = new PDFPage(200, 300);

      const name1 = page.addFont({} as PDFFont);
      const name2 = page.addFont({} as PDFFont);

      expect(name1).toEqual(PDFName.of('F1'));
      expect(name2).toEqual(PDFName.of('F2'));
    });

    it('tracks fonts for later registration', () => {
      const page = new PDFPage(200, 300);
      const font1 = {} as PDFFont;
      const font2 = {} as PDFFont;

      page.addFont(font1);
      page.addFont(font2);

      expect([...page.fonts()]).toEqual([
        [PDFName.of('F1'), font1],
        [PDFName.of('F2'), font2],
      ]);
    });
  });

  describe('addLink', () => {
    it('adds a URL link', () => {
      const page = new PDFPage(200, 300);

      page.addLink({ type: 'url', x: 10, y: 20, width: 100, height: 50, url: 'https://example.com' });

      expect([...page.links()]).toEqual([
        { type: 'url', x: 10, y: 20, width: 100, height: 50, url: 'https://example.com' },
      ]);
    });

    it('adds multiple links', () => {
      const page = new PDFPage(200, 300);

      page.addLink({ type: 'url', x: 10, y: 20, width: 100, height: 50, url: 'https://example.com' });
      page.addLink({ type: 'destination', x: 50, y: 60, width: 80, height: 30, destination: 'section2' });

      expect([...page.links()]).toHaveLength(2);
    });
  });

  describe('addDestination', () => {
    it('adds a named destination', () => {
      const page = new PDFPage(200, 300);

      page.addDestination({ name: 'chapter1', x: 0, y: 300 });

      expect([...page.destinations()]).toEqual([{ name: 'chapter1', x: 0, y: 300 }]);
    });

    it('adds multiple destinations', () => {
      const page = new PDFPage(200, 300);

      page.addDestination({ name: 'chapter1', x: 0, y: 300 });
      page.addDestination({ name: 'section1.1', x: 0, y: 250 });

      expect([...page.destinations()]).toHaveLength(2);
    });
  });
});
