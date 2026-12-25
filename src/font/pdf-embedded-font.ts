import type { SubsetResult } from '@ralfstx/opentype';
import { CffOperators, createCffSubsetTable, createSubset, Font, NameIDs, TextShaper } from '@ralfstx/opentype';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import type { PDFContext } from '../document/pdf-context.ts';
import { deriveFontFlags } from './font-flags.ts';
import type { FontStyle, ShapedGlyph, ShapeOptions } from './pdf-font.ts';
import { PDFFont } from './pdf-font.ts';

/**
 * Represents a font that is embedded in a PDFDocument. Supports fonts
 * with TrueType outlines and with CFF outlines, except for CID-keyed
 * CFF fonts.
 */
export class PDFEmbeddedFont extends PDFFont {
  private readonly font: Font;
  // The .notdef glyph always has CID 0, also when it stands for a character missing in the font
  private readonly glyphIdToCidMap: Map<number, number> = new Map([[0, 0]]);
  private readonly glyphIds: number[] = [0];
  // The .notdef glyph stands for characters missing in the font, which are extracted as U+FFFD
  // (replacement character)
  private readonly codePoints: number[][] = [[0xfffd]];
  private readonly name: string;
  private readonly scale: number;
  private shaper: TextShaper | undefined;

  override readonly key: string;
  override readonly ascent: number;
  override readonly descent: number;
  override readonly capHeight: number;
  override readonly lineGap: number;

  readonly fontName: string;
  readonly familyName: string;
  readonly style: FontStyle;
  readonly weight: number;

  constructor(data: Uint8Array) {
    super();
    this.font = Font.fromData(data);
    this.style = this.font.style;
    this.weight = this.font.weight ?? 400;

    // Names of subset fonts must be prefixed with a tag created from six uppercase letters
    const tag = Array.from({ length: 6 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
    this.fontName = this.font.fontName ?? 'Unnamed';
    this.name = tag + '+' + this.extractPostScriptName();
    this.familyName = this.extractFamilyName();
    this.scale = 1000 / this.font.unitsPerEm;
    this.ascent = this.font.ascent * this.scale;
    this.descent = this.font.descent * this.scale;
    this.lineGap = this.font.lineGap * this.scale;
    // If the font neither declares nor allows to measure the cap height, estimate it as 70% of
    // the ascent (a common ratio)
    this.capHeight = (this.font.capHeight ?? Math.round(this.font.ascent * 0.7)) * this.scale;

    if (this.font.type === 'CFF') {
      const cff = this.font.tables.CFF;
      if (!cff) {
        throw new Error('Font is missing required CFF table');
      }
      if (cff.isCidKeyed) {
        throw new Error('CID-keyed CFF fonts are not supported');
      }
    } else if (this.font.type !== 'TrueType') {
      throw new Error(`Unsupported font type: ${this.font.type}`);
    }
    this.key = `emb:${this.name}`;
  }

  override shapeText(text: string, opts?: ShapeOptions): ShapedGlyph[] {
    this.shaper ??= new TextShaper(this.font);

    const hmtx = this.font.tables.hmtx;

    return this.shaper.shape(text, opts).glyphs.map((glyph) => {
      const glyphId = this.acquireCid(glyph.glyphId, glyph.codePoints);
      // PDF viewers advance by the glyph width in `/W`, which is taken from the `hmtx` table.
      // The shaper may deviate from it, e.g. it sets the advance of mark glyphs to zero. Report
      // the rounded `/W` width as advance and move any difference into the advance adjustment.
      // Unadjusted glyphs are reported with their rounded width to keep the `TJ` arrays short.
      const width = hmtx?.getMetric(glyph.glyphId)?.advanceWidth ?? glyph.advance;
      const advance = Math.round(width * this.scale);
      const shapedAdvance = glyph.advance + (glyph.advanceAdjust ?? 0);
      const advanceAdjust = shapedAdvance !== width ? shapedAdvance * this.scale - advance : 0;

      return {
        glyphId,
        codePoints: glyph.codePoints,
        advance,
        ...(advanceAdjust ? { advanceAdjust } : {}),
        ...(glyph.xOffset ? { xOffset: glyph.xOffset * this.scale } : {}),
        ...(glyph.yOffset ? { yOffset: glyph.yOffset * this.scale } : {}),
      };
    });
  }

  acquireCid(glyphId: number, codePoints: number[]): number {
    let cid = this.glyphIdToCidMap.get(glyphId);
    if (cid === undefined) {
      cid = this.glyphIds.length;
      this.glyphIdToCidMap.set(glyphId, cid);
      this.glyphIds.push(glyphId);
      this.codePoints.push(codePoints);
    }
    return cid;
  }

  override register(context: PDFContext): PDFRef {
    const { fontData, glyphIdMapping } = this.createSubsetFont();
    // The CIDs used in the content streams are mapped to the glyph IDs of the subset font by
    // identity, so the subset must contain the glyphs in the order of their CIDs.
    this.glyphIds.forEach((glyphId, cid) => {
      if (glyphIdMapping.get(glyphId) !== cid) {
        throw new Error(`Glyph ID in subset font does not match CID ${cid}`);
      }
    });

    return this.registerFont(context, fontData);
  }

  /**
   * Creates the subset font to embed: a font file for fonts with TrueType outlines, and a bare
   * CID-keyed CFF table for fonts with CFF outlines.
   */
  private createSubsetFont(): SubsetResult {
    if (this.font.type === 'CFF') {
      const { tableData, glyphIdMapping } = createCffSubsetTable(this.font, this.glyphIds);
      return { fontData: tableData, glyphIdMapping };
    }
    return createSubset(this.font, this.glyphIds);
  }

  private registerFont(context: PDFContext, fontData: Uint8Array): PDFRef {
    const isCff = this.font.type === 'CFF';

    // Compute widths array for the CIDFont
    const { widths, defaultWidth } = computeWidths(this.font, this.glyphIds);

    // Build PDF structures in dependency order (leaf objects first)

    // 1. Font file stream (embedded subset font)
    const fontFile = PDFStream.compressed(
      fontData,
      // Length1 is required for FontFile2 (TrueType), the uncompressed length of the font file
      isCff ? PDFDict.of({ Subtype: 'CIDFontType0C' }) : PDFDict.of({ Length1: fontData.length }),
    );
    const fontFileRef = context.addObject(fontFile);

    // 2. Font descriptor (references font file)
    const fontDescriptor = new PDFDict();
    fontDescriptor.set('Type', 'FontDescriptor');
    fontDescriptor.set('FontName', this.name);
    fontDescriptor.set('Flags', deriveFontFlags(this.font));
    const { xMin, yMin, xMax, yMax } = this.font.bbox;
    fontDescriptor.set('FontBBox', PDFArray.of([xMin, yMin, xMax, yMax].map((n) => Math.round(n * this.scale))));
    fontDescriptor.set('ItalicAngle', this.font.italicAngle);
    fontDescriptor.set('Ascent', Math.round(this.font.ascent * this.scale));
    fontDescriptor.set('Descent', Math.round(this.font.descent * this.scale));
    fontDescriptor.set('CapHeight', Math.round(this.capHeight));
    if (this.font.xHeight !== undefined) {
      fontDescriptor.set('XHeight', Math.round(this.font.xHeight * this.scale));
    }
    fontDescriptor.set('StemV', this.getStemV());
    fontDescriptor.set(isCff ? 'FontFile3' : 'FontFile2', fontFileRef);
    const fontDescriptorRef = context.addObject(fontDescriptor);

    // 3. CIDFont dictionary (references font descriptor)
    const cidFont = new PDFDict();
    cidFont.set('Type', 'Font');
    cidFont.set('Subtype', isCff ? 'CIDFontType0' : 'CIDFontType2');
    cidFont.set('BaseFont', this.name);
    cidFont.set(
      'CIDSystemInfo',
      PDFDict.of({
        Registry: PDFString.of('Adobe'),
        Ordering: PDFString.of('Identity'),
        Supplement: 0,
      }),
    );
    cidFont.set('FontDescriptor', fontDescriptorRef);
    cidFont.set('DW', defaultWidth);
    cidFont.set('W', widths);
    // CFF outlines are selected by CID, only TrueType outlines need a mapping to glyph IDs
    if (!isCff) cidFont.set('CIDToGIDMap', 'Identity');
    const cidFontRef = context.addObject(cidFont);

    // 4. ToUnicode CMap stream (for text extraction/copy-paste)
    const toUnicodeStream = createToUnicodeCMap(this.codePoints);
    const toUnicodeRef = context.addObject(toUnicodeStream);

    // 5. Type0 font dictionary (references CIDFont and ToUnicode)
    const type0Font = new PDFDict();
    type0Font.set('Type', 'Font');
    type0Font.set('Subtype', 'Type0');
    // With a CIDFontType0 descendant, the name should include the name of the CMap
    type0Font.set('BaseFont', isCff ? `${this.name}-Identity-H` : this.name);
    type0Font.set('Encoding', 'Identity-H');
    type0Font.set('DescendantFonts', PDFArray.of([cidFontRef]));
    type0Font.set('ToUnicode', toUnicodeRef);

    return context.addObject(type0Font);
  }

  private getStemV(): number {
    const stdVW = this.font.tables.CFF?.privateDict?.get(CffOperators.stdVW)?.[0];
    if (stdVW !== undefined) return Math.round(stdVW * this.scale);
    // Fonts with TrueType outlines don't store StemV, and in CFF fonts it is optional.
    // Estimate it from usWeightClass using PDFLib's formula.
    // See https://stackoverflow.com/a/35543715 and
    // https://fossies.org/dox/PDFlib-Lite-7.0.5p3/ft__font_8c_source.html
    return Math.round(50 + (this.weight / 65) ** 2);
  }

  /**
   * Returns the name to identify the font by in the PDF. This should be the PostScript name of
   * the font. Unlike the full name, e.g. "Open Sans Light", it contains no spaces, e.g.
   * "OpenSans-Light".
   */
  private extractPostScriptName(): string {
    const postScriptName = this.font.tables?.name?.findName(NameIDs.postscriptName)?.name;
    return toPostScriptName(postScriptName, this.fontName);
  }

  private extractFamilyName(): string {
    const name = this.font.tables?.name;
    // The typographic family (name ID 16) is only present when the legacy family (name ID 1)
    // deviates from it. Fonts with more than the four styles regular, italic, bold, and bold
    // italic must distribute the remaining styles over separate legacy families, e.g. "Inter
    // Semi Bold", to stay compatible with the four-styles-per-family model of legacy systems.
    return (
      name?.findName(NameIDs.typographicFamilyName)?.name ?? name?.findName(NameIDs.fontFamilyName)?.name ?? 'Unnamed'
    );
  }
}

/**
 * Returns the first of the given names that is usable as a PostScript name, without the
 * characters that are not allowed in PostScript names, or "Unnamed" if there is none.
 */
export function toPostScriptName(...names: (string | undefined)[]): string {
  for (const name of names) {
    const cleaned = name?.replaceAll(/[^\x21-\x7e]|[()[\]{}<>/%]/g, '');
    if (cleaned) return cleaned;
  }
  return 'Unnamed';
}

/**
 * Computes the widths array and default width for the CIDFont.
 * Uses the format [cid [w1 w2 w3 ...]] for consecutive CIDs with different widths.
 */
function computeWidths(
  font: Font,
  glyphIds: number[],
): {
  widths: PDFArray;
  defaultWidth: number;
} {
  const hmtx = font.tables.hmtx;
  if (!hmtx) {
    throw new Error('Font is missing required hmtx table');
  }

  const scale = 1000 / font.unitsPerEm;

  // Get all widths and find the most common one as the default
  const widthCounts = new Map<number, number>();
  const cidWidths = new Map<number, number>();

  for (let cid = 0; cid < glyphIds.length; cid++) {
    const glyphId = glyphIds[cid];
    const width = Math.round((hmtx.getMetric(glyphId)?.advanceWidth ?? 0) * scale);
    cidWidths.set(cid, width);
    widthCounts.set(width, (widthCounts.get(width) ?? 0) + 1);
  }

  // Find the most common width to use as default
  let defaultWidth = 1000;
  let maxCount = 0;
  for (const [width, count] of widthCounts) {
    if (count > maxCount) {
      maxCount = count;
      defaultWidth = width;
    }
  }

  // Build the widths array, only including CIDs with non-default widths
  // Using format: [startCid [w1 w2 ...]] for consecutive CIDs
  const sortedCids = [...cidWidths.keys()].sort((a, b) => a - b);
  const widthsArray = new PDFArray();

  let i = 0;
  while (i < sortedCids.length) {
    const startCid = sortedCids[i];
    const startWidth = cidWidths.get(startCid)!;

    // Skip if this CID has the default width
    if (startWidth === defaultWidth) {
      i++;
      continue;
    }

    // Collect consecutive CIDs
    const consecutiveWidths: number[] = [startWidth];
    let j = i + 1;
    while (j < sortedCids.length && sortedCids[j] === sortedCids[j - 1] + 1) {
      const width = cidWidths.get(sortedCids[j])!;
      // Stop if we hit a default width (we'll start a new range after)
      if (width === defaultWidth) break;
      consecutiveWidths.push(width);
      j++;
    }

    widthsArray.push(startCid);
    widthsArray.push(PDFArray.of(consecutiveWidths));

    i = j;
  }

  return { widths: widthsArray, defaultWidth };
}

/**
 * Creates a ToUnicode CMap that maps CIDs to Unicode code points.
 * This allows text extraction and copy/paste to work correctly.
 */
function createToUnicodeCMap(codePoints: number[][]): PDFStream {
  // Build the CMap content
  const lines: string[] = [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo <<',
    '  /Registry (Adobe)',
    '  /Ordering (UCS)',
    '  /Supplement 0',
    '>> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
  ];

  // Group into chunks of 100 (PDF limit for bfchar)
  const chunkSize = 100;
  for (let i = 0; i < codePoints.length; i += chunkSize) {
    const chunk = codePoints.slice(i, i + chunkSize);
    lines.push(`${chunk.length} beginbfchar`);
    for (let j = 0; j < chunk.length; j++) {
      const cp = chunk[j];
      const cid = i + j;
      const cidHex = cid.toString(16).toUpperCase().padStart(4, '0');
      const unicodeHex = cp.map(toUnicodeHex).join('');
      lines.push(`<${cidHex}> <${unicodeHex}>`);
    }
    lines.push('endbfchar');
  }

  lines.push('endcmap');
  lines.push('CMapName currentdict /CMap defineresource pop');
  lines.push('end');
  lines.push('end');

  const cmapContent = lines.join('\n');
  return PDFStream.compressed(new TextEncoder().encode(cmapContent));
}

/**
 * Converts a Unicode code point to its hex string representation for ToUnicode CMap.
 * Handles surrogate pairs for code points above 0xFFFF.
 */
function toUnicodeHex(codePoint: number): string {
  if (codePoint <= 0xffff) {
    return codePoint.toString(16).toUpperCase().padStart(4, '0');
  }
  // For code points above 0xFFFF, use surrogate pairs
  const highSurrogate = Math.floor((codePoint - 0x10000) / 0x400) + 0xd800;
  const lowSurrogate = ((codePoint - 0x10000) % 0x400) + 0xdc00;
  return (
    highSurrogate.toString(16).toUpperCase().padStart(4, '0') + lowSurrogate.toString(16).toUpperCase().padStart(4, '0')
  );
}
