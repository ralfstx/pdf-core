import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CffTable, Font } from '@ralfstx/opentype';
import { inflate } from 'pako';
import { describe, expect, it } from 'vitest';

import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFName } from '../core/pdf-name.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFStream } from '../core/pdf-stream.ts';
import { write } from '../core/test-utils.ts';
import { PDFContext } from '../document/pdf-context.ts';
import { PDFEmbeddedFont, toPostScriptName } from './pdf-embedded-font.ts';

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

  describe('fontName', () => {
    it('returns the full name of the font', async () => {
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');

      expect(font.fontName).toBe('Open Sans Light');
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

  describe('shapeText', () => {
    it('reports the hmtx width as advance of mark glyphs and compensates it', async () => {
      // In Gentium, the spacing mark U+1FBF (psili) has an hmtx width of 383 units, but the
      // shaper sets the advance of mark glyphs to zero
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      const [, mark] = font.shapeText('a\u1fbfb');

      expect(mark.advance).toBe(187); // 383 * 1000 / 2048, rounded like in `/W`
      expect(mark.advanceAdjust).toBe(-187);
    });

    it('uses CID 0 for characters that are missing in the font', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      const glyphs = font.shapeText('a\u4e2db\u6587');

      expect(glyphs.map((g) => g.glyphId)).toEqual([1, 0, 2, 0]);
    });

    it('does not add an advance adjustment for regular glyphs', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');

      const glyphs = font.shapeText('ab');

      expect(glyphs.map((g) => g.advanceAdjust)).toEqual([undefined, undefined]);
    });
  });

  describe('register', () => {
    it('uses the last advance width for glyphs beyond the hmtx metrics', async () => {
      // OpenSans-Light has 1140 glyphs but only 1139 entries in hMetrics, glyph 1139 shares
      // the last advance width of 463 units
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');
      font.acquireCid(1139, [0xe000]);

      const cidFont = registerAndFind(font, 'CIDFontType2');

      expect(write(cidFont.get('W')!)).toBe('[1 [226]]');
    });

    it('maps the .notdef glyph to the replacement character in the ToUnicode CMap', async () => {
      const font = await loadFont('gentium', 'Gentium-Regular.ttf');
      font.shapeText('a\u4e2d');
      const context = new PDFContext();
      font.register(context);

      const type0Font = findDict(context, 'Type0');
      const toUnicode = context.getObject(type0Font.get('ToUnicode') as PDFRef) as PDFStream;
      const cmap = new TextDecoder().decode(inflate(toUnicode.content));

      expect(cmap).toContain('<0000> <FFFD>\n<0001> <0061>\n');
    });

    it('names the font by its PostScript name with a subset tag', async () => {
      // OpenSans-Light has the full name "Open Sans Light"
      const font = await loadFont('opensans', 'OpenSans-Light.ttf');
      const subsetName = /^\/[A-Z]{6}\+OpenSans-Light$/;

      expect(write(registerAndFind(font, 'FontDescriptor', 'Type').get('FontName')!)).toMatch(subsetName);
      expect(write(registerAndFind(font, 'CIDFontType2').get('BaseFont')!)).toMatch(subsetName);
    });

    it('describes the font metrics in the font descriptor', async () => {
      const font = await loadFont('gentium', 'Gentium-Italic.ttf');

      const descriptor = registerAndFind(font, 'FontDescriptor', 'Type');

      expect(write(descriptor.get('Flags')!)).toBe('68'); // symbolic, italic
      expect(write(descriptor.get('ItalicAngle')!)).toBe('-8');
      expect(write(descriptor.get('CapHeight')!)).toBe('615');
      expect(write(descriptor.get('XHeight')!)).toBe('454');
    });

    describe('with TrueType outlines', () => {
      it('embeds the font as FontFile2 with its length', async () => {
        const font = await loadFont('gentium', 'Gentium-Regular.ttf');
        font.shapeText('abc');
        const context = new PDFContext();
        font.register(context);

        const descriptor = findDict(context, 'FontDescriptor', 'Type');
        const fontFile = context.getObject(descriptor.get('FontFile2') as PDFRef) as PDFStream;

        expect(descriptor.get('FontFile3')).toBeUndefined();
        expect(fontFile.dict.get('Subtype')).toBeUndefined();
        expect(write(fontFile.dict.get('Length1')!)).toBe(String(inflate(fontFile.content).length));
      });

      it('maps CIDs to glyph IDs by identity', async () => {
        const font = await loadFont('gentium', 'Gentium-Regular.ttf');
        font.shapeText('abc');

        const cidFont = registerAndFind(font, 'CIDFontType2');

        expect(write(cidFont.get('CIDToGIDMap')!)).toBe('/Identity');
      });

      it('embeds the glyphs in the order of their CIDs', async () => {
        // In Gentium, "é" is a composite glyph. The glyphs it is built from are part of the
        // subset, but must not take the place of the glyphs in use.
        const font = await loadFont('gentium', 'Gentium-Regular.ttf');
        const cids = font.shapeText('éa').map((glyph) => glyph.glyphId);
        const context = new PDFContext();
        font.register(context);

        const descriptor = findDict(context, 'FontDescriptor', 'Type');
        const fontFile = context.getObject(descriptor.get('FontFile2') as PDFRef) as PDFStream;
        const subset = Font.fromData(inflate(fontFile.content));

        expect(cids).toEqual([1, 2]);
        expect(subset.numGlyphs).toBeGreaterThan(3);
        expect(subset.glyphMapping.get(0xe9)).toBe(1);
        expect(subset.glyphMapping.get(0x61)).toBe(2);
      });

      it('registers a font that was used with characters that are missing in the font', async () => {
        const font = await loadFont('gentium', 'Gentium-Regular.ttf');
        font.shapeText('a\u4e2db');
        const context = new PDFContext();
        font.register(context);

        const descriptor = findDict(context, 'FontDescriptor', 'Type');
        const fontFile = context.getObject(descriptor.get('FontFile2') as PDFRef) as PDFStream;
        const subset = Font.fromData(inflate(fontFile.content));

        expect(subset.numGlyphs).toBe(3); // .notdef, a, b
      });

      it('names the Type0 font like the CID font', async () => {
        const font = await loadFont('gentium', 'Gentium-Regular.ttf');

        const cidFontName = write(registerAndFind(font, 'CIDFontType2').get('BaseFont')!);
        const type0FontName = write(registerAndFind(font, 'Type0').get('BaseFont')!);

        expect(type0FontName).toBe(cidFontName);
      });

      it('estimates StemV from the weight', async () => {
        const font = await loadFont('opensans', 'OpenSans-Light.ttf');

        const descriptor = registerAndFind(font, 'FontDescriptor', 'Type');

        expect(write(descriptor.get('StemV')!)).toBe('71'); // 50 + (300 / 65)², rounded
      });
    });

    describe('with CFF outlines', () => {
      it('embeds the font as FontFile3 with subtype CIDFontType0C', async () => {
        const font = await loadFont('source-sans', 'SourceSans3-Regular.otf');
        font.shapeText('abc');
        const context = new PDFContext();
        font.register(context);

        const descriptor = findDict(context, 'FontDescriptor', 'Type');
        const fontFile = context.getObject(descriptor.get('FontFile3') as PDFRef) as PDFStream;

        expect(descriptor.get('FontFile2')).toBeUndefined();
        expect(write(fontFile.dict.get('Subtype')!)).toBe('/CIDFontType0C');
        expect(fontFile.dict.get('Length1')).toBeUndefined();
      });

      it('embeds a CID-keyed CFF table with only the glyphs in use', async () => {
        const font = await loadFont('source-sans', 'SourceSans3-Regular.otf');
        font.shapeText('abc');

        const cff = registerAndReadCffTable(font);

        expect(cff.isCidKeyed).toBe(true);
        expect(cff.numGlyphs).toBe(4); // .notdef, a, b, c
      });

      it('embeds the glyphs in the order of their CIDs', async () => {
        const fontData = await readFile(join('fonts', 'source-sans', 'SourceSans3-Regular.otf'));
        const original = Font.fromData(fontData);
        const originalCff = original.tables.CFF!;
        const font = new PDFEmbeddedFont(fontData);
        const cids = font.shapeText('éa').map((glyph) => glyph.glyphId);

        const cff = registerAndReadCffTable(font);

        expect(cids).toEqual([1, 2]);
        expect(cff.charset).toEqual([0, 1, 2]);
        expect(toBytes(cff.readCharString(1))).toEqual(
          toBytes(originalCff.readCharString(original.glyphMapping.get(0xe9)!)),
        );
        expect(toBytes(cff.readCharString(2))).toEqual(
          toBytes(originalCff.readCharString(original.glyphMapping.get(0x61)!)),
        );
      });

      it('registers a font that was used with characters that are missing in the font', async () => {
        const font = await loadFont('source-sans', 'SourceSans3-Regular.otf');
        const cids = font.shapeText('a\u4e2db').map((glyph) => glyph.glyphId);

        const cff = registerAndReadCffTable(font);

        expect(cids).toEqual([1, 0, 2]);
        expect(cff.numGlyphs).toBe(3); // .notdef, a, b
      });

      it('creates a CIDFontType0 font without a CID to GID map', async () => {
        const font = await loadFont('source-sans', 'SourceSans3-Regular.otf');
        font.shapeText('abc');

        const cidFont = registerAndFind(font, 'CIDFontType0');

        expect(cidFont.get('CIDToGIDMap')).toBeUndefined();
        expect(write(cidFont.get('W')!)).toBe('[1 [504 553 456]]');
      });

      it('adds the name of the CMap to the name of the Type0 font', async () => {
        const font = await loadFont('source-sans', 'SourceSans3-Regular.otf');

        const cidFontName = write(registerAndFind(font, 'CIDFontType0').get('BaseFont')!);
        const type0FontName = write(registerAndFind(font, 'Type0').get('BaseFont')!);

        expect(cidFontName).toMatch(/^\/[A-Z]{6}\+SourceSans3-Regular$/);
        expect(type0FontName).toBe(`${cidFontName}-Identity-H`);
      });

      it('takes StemV from the Private DICT', async () => {
        const font = await loadFont('source-sans', 'SourceSans3-Regular.otf');

        const descriptor = registerAndFind(font, 'FontDescriptor', 'Type');

        expect(write(descriptor.get('StemV')!)).toBe('84'); // StdVW of the font
      });
    });
  });
});

describe('toPostScriptName', () => {
  it('returns a valid PostScript name unchanged', () => {
    expect(toPostScriptName('OpenSans-Light', 'Open Sans Light')).toBe('OpenSans-Light');
  });

  it('removes characters that are not allowed in PostScript names', () => {
    expect(toPostScriptName('Open Sans [Light] (50%) <a/b> {c} é')).toBe('OpenSansLight50abc');
  });

  it('falls back to the next name if a name is missing', () => {
    expect(toPostScriptName(undefined, 'Open Sans Light')).toBe('OpenSansLight');
  });

  it('falls back to the next name if a name has no usable characters', () => {
    expect(toPostScriptName('', 'Open Sans Light')).toBe('OpenSansLight');
    expect(toPostScriptName('日本語', 'Open Sans Light')).toBe('OpenSansLight');
  });

  it('returns "Unnamed" if no name is usable', () => {
    expect(toPostScriptName(undefined, ' ')).toBe('Unnamed');
  });
});

function registerAndReadCffTable(font: PDFEmbeddedFont): CffTable {
  const context = new PDFContext();
  font.register(context);
  const descriptor = findDict(context, 'FontDescriptor', 'Type');
  const fontFile = context.getObject(descriptor.get('FontFile3') as PDFRef) as PDFStream;
  const data = inflate(fontFile.content);
  return CffTable.read(new DataView(data.buffer, data.byteOffset, data.byteLength));
}

function toBytes(view: DataView): number[] {
  return [...new Uint8Array(view.buffer, view.byteOffset, view.byteLength)];
}

function registerAndFind(font: PDFEmbeddedFont, name: string, key = 'Subtype'): PDFDict {
  const context = new PDFContext();
  font.register(context);
  return findDict(context, name, key);
}

function findDict(context: PDFContext, name: string, key = 'Subtype'): PDFDict {
  for (const [, obj] of context.objects()) {
    if (obj instanceof PDFDict && (obj.get(key) as PDFName | undefined)?.name === name) {
      return obj;
    }
  }
  throw new Error(`No ${name} dict found`);
}
