import { Buffer } from 'node:buffer';

import { create, Font } from 'fontkit';
import { PDFArray } from 'src/core/PDFArray.ts';
import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFName } from 'src/core/PDFName.ts';
import { PDFNumber } from 'src/core/PDFNumber.ts';
import { PDFRef } from 'src/core/PDFRef.ts';
import { FlateDecodeFilter, PDFStream } from 'src/core/PDFStream.ts';
import { PDFDocument } from 'src/document/PDFDocument.ts';

import { deriveFontFlags } from './FontFlags.ts';

/**
 * Represents an font that is embedded in a PDFDocument.
 */
export class PDFEmbeddedFont {
  readonly font: Font;
  readonly data: Uint8Array;
  readonly scale: number;
  readonly name: string;

  constructor(data: ArrayBufferLike) {
    this.data = new Uint8Array(data);
    this.font = create(Buffer.from(this.data));
    this.scale = 1000 / this.font.unitsPerEm;
    this.name = this.font.postscriptName;
    if (!this.name) throw new Error('Could not find font name');
    // Only TTF fonts supported for now
    const type = (this.font as any).type;
    if (type !== 'TTF') throw new Error(`Unsupported font type: ${type}`);
  }

  embed(doc: PDFDocument): PDFRef {
    const fontObject = new PDFDict();
    const fontObjectRef = doc.context.addObject(fontObject);

    const fontDescriptor = new PDFDict();
    const fontDescriptorRef = doc.context.addObject(fontDescriptor);

    // PDF 1.7 recommends to store the widths as an indirect object
    const fontWidths = PDFArray.of(this.#computeWidths());
    const fontWidthsRef = doc.context.addObject(fontWidths);

    const fontFile = new PDFStream(this.data, { filter: new FlateDecodeFilter() });
    const fontFileRef = doc.context.addObject(fontFile);

    // Estimate StemV
    // See https://stackoverflow.com/a/35543715/247159
    const usWeightClass = (this.font as any)['OS/2'].usWeightClass;
    const stemV = 10 + (220 * (usWeightClass - 50)) / 900;

    // font object

    fontObject.set('Type', PDFName.of('Font'));
    fontObject.set('Subtype', PDFName.of('TrueType'));
    // PDF 1.7 recommends to use the same name in font object BaseFont and font descriptor FontName
    fontObject.set('BaseFont', PDFName.of(this.name));
    fontObject.set('FirstChar', PDFNumber.of(this.font.characterSet[0] ?? 0));
    fontObject.set('LastChar', PDFNumber.of(this.font.characterSet.at(-1) ?? 0));
    fontObject.set('Widths', fontWidthsRef);
    fontObject.set('FontDescriptor', fontDescriptorRef);

    // font descriptor

    fontDescriptor.set('Type', PDFName.of('FontDescriptor'));
    // PDF 1.7 recommends to use the same name in font object BaseFont and font descriptor FontName
    fontDescriptor.set('FontName', PDFName.of(this.name));
    fontDescriptor.set('Flags', PDFNumber.of(deriveFontFlags(this.font)));
    fontDescriptor.set('FontBBox', PDFArray.of(this.#getFontBBox()));
    fontDescriptor.set('ItalicAngle', PDFNumber.of(this.font.italicAngle));
    fontDescriptor.set('Ascent', PDFNumber.of(this.font.ascent * this.scale));
    fontDescriptor.set('Descent', PDFNumber.of(this.font.descent * this.scale));
    fontDescriptor.set(
      'CapHeight',
      PDFNumber.of((this.font.capHeight ?? this.font.ascent) * this.scale),
    );
    fontDescriptor.set('StemV', PDFNumber.of(stemV));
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
    const widths: number[] = new Array(length);
    for (let idx = 0; idx < length; idx++) {
      const glyph = this.font.glyphForCodePoint(firstChar + idx);
      // TODO: workaround for https://github.com/foliojs/fontkit/issues/303
      try {
        widths[idx] = Math.round(glyph.advanceWidth * this.scale);
      } catch (error) {
        console.error(`Error reading width for #${firstChar + idx} in '${this.name}': ${error}`);
        widths[idx] = 0;
      }
    }
    return widths;
  }
}
