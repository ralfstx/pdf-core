import { describe, expect, it } from 'vitest';

import { ContentStream } from './content-stream.ts';
import { PDFPage } from './pdf-page.ts';

describe('PDFPage', () => {
  describe('constructor', () => {
    it('sets width and height', () => {
      const page = new PDFPage(200, 300);

      expect(page.width).toBe(200);
      expect(page.height).toBe(300);
    });

    it('creates empty content stream', () => {
      const page = new PDFPage(200, 300);

      expect(page.contentStream).toBeInstanceOf(ContentStream);
    });

    it('defaults rotate to 0', () => {
      const page = new PDFPage(200, 300);

      expect(page.rotation).toBe(0);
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
