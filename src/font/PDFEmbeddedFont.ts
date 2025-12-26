import { Buffer } from 'node:buffer';

import type { Font } from 'fontkit';
import { create } from 'fontkit';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import type { PDFRef } from '../core/PDFRef.ts';
import { FlateDecodeFilter, PDFStream } from '../core/PDFStream.ts';
import type { PDFDocument } from '../document/PDFDocument.ts';
import { deriveFontFlags } from './FontFlags.ts';
import type { PDFFont } from './PDFFont.ts';

/**
 * Represents an font that is embedded in a PDFDocument.
 */
export class PDFEmbeddedFont implements PDFFont {
  readonly font: Font;
  readonly data: Uint8Array;
  readonly scale: number;
  readonly name: string;
  #fontObjectRef: PDFRef | undefined;

  constructor(data: Uint8Array) {
    this.data = data;
    this.font = create(Buffer.from(this.data)) as Font;
    this.scale = 1000 / this.font.unitsPerEm;
    this.name = this.font.postscriptName;
    if (!this.name) throw new Error('Could not find font name');
    // Only TTF fonts supported for now
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
    const type = (this.font as any).type;
    if (type !== 'TTF') throw new Error(`Unsupported font type: ${type}`);
  }

  _addToDocument(document: PDFDocument): PDFRef {
    return (this.#fontObjectRef ??= this.#registerFont(document));
  }

  #registerFont(document: PDFDocument): PDFRef {
    const fontObject = new PDFDict();
    const fontObjectRef = document.context.addObject(fontObject);

    const fontDescriptor = new PDFDict();
    const fontDescriptorRef = document.context.addObject(fontDescriptor);

    // PDF 1.7 recommends to store the widths as an indirect object
    const fontWidths = PDFArray.of(this.#computeWidths());
    const fontWidthsRef = document.context.addObject(fontWidths);

    const fontFile = new PDFStream(this.data, { filter: new FlateDecodeFilter() });
    const fontFileRef = document.context.addObject(fontFile);

    // Estimate StemV
    // See https://stackoverflow.com/a/35543715/247159
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
    const usWeightClass = (this.font as any)['OS/2'].usWeightClass;
    const stemV = 10 + (220 * (usWeightClass - 50)) / 900;

    // font object

    fontObject.set('Type', 'Font');
    fontObject.set('Subtype', 'TrueType');
    // PDF 1.7 recommends to use the same name in font object BaseFont and font descriptor FontName
    fontObject.set('BaseFont', this.name);
    fontObject.set('FirstChar', this.font.characterSet[0] ?? 0);
    fontObject.set('LastChar', this.font.characterSet.at(-1) ?? 0);
    fontObject.set('Widths', fontWidthsRef);
    fontObject.set('FontDescriptor', fontDescriptorRef);

    // font descriptor

    fontDescriptor.set('Type', 'FontDescriptor');
    // PDF 1.7 recommends to use the same name in font object BaseFont and font descriptor FontName
    fontDescriptor.set('FontName', this.name);
    fontDescriptor.set('Flags', deriveFontFlags(this.font));
    fontDescriptor.set('FontBBox', PDFArray.of(this.#getFontBBox()));
    fontDescriptor.set('ItalicAngle', this.font.italicAngle);
    fontDescriptor.set('Ascent', this.font.ascent * this.scale);
    fontDescriptor.set('Descent', this.font.descent * this.scale);
    fontDescriptor.set('CapHeight', (this.font.capHeight ?? this.font.ascent) * this.scale);
    fontDescriptor.set('StemV', stemV);
    fontDescriptor.set('FontFile2', fontFileRef);

    return fontObjectRef;
  }

  #getFontBBox(): number[] {
    const bbox = this.font.bbox;
    return [bbox.minX, bbox.minY, bbox.maxX, bbox.maxY].map((n) => n * this.scale);
  }

  #computeWidths(): number[] {
    const firstChar = this.font.characterSet[0] ?? 0;
    const lastChar = this.font.characterSet.at(-1) ?? firstChar;
    const length = lastChar - firstChar + 1;
    const widths: number[] = new Array<number>(length);
    for (let idx = 0; idx < length; idx++) {
      const glyph = this.font.glyphForCodePoint(firstChar + idx);
      // TODO: workaround for https://github.com/foliojs/fontkit/issues/303
      try {
        widths[idx] = Math.round(glyph.advanceWidth * this.scale);
      } catch (error) {
        console.error(
          `Error reading width for #${firstChar + idx} in '${this.name}': ${error instanceof Error ? error.message : String(error)}`,
        );
        widths[idx] = 0;
      }
    }
    return widths;
  }
}
