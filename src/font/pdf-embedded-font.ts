import { createSubset, Font, FsSelection, MacStyle, NameIDs, TextShaper } from '@ralfstx/opentype';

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
 * Represents an font that is embedded in a PDFDocument.
 */
export class PDFEmbeddedFont extends PDFFont {
  private readonly font: Font;
  private readonly glyphIdToCidMap: Map<number, number> = new Map();
  private readonly glyphIds: number[] = [0];
  private readonly codePoints: number[][] = [[0]];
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
    this.style = this.extractStyle();
    this.weight = this.extractWeight();

    // Names of subset fonts must be prefixed with a tag created from six uppercase letters
    const tag = Array.from({ length: 6 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
    this.name = tag + '+' + (this.font.fontName ?? 'Unnamed');
    this.fontName = this.font.fontName ?? 'Unnamed';
    this.familyName = this.extractFamilyName();
    this.scale = 1000 / this.font.unitsPerEm;
    this.ascent = this.font.ascent * this.scale;
    this.descent = this.font.descent * this.scale;
    this.lineGap = this.font.lineGap * this.scale;
    // CapHeight: height of flat capital letters (H, I, X).
    // If not available in OS/2, estimate as 70% of ascent (a common ratio).
    const os2 = this.font.tables['OS/2'];
    this.capHeight = (os2?.sCapHeight ?? Math.round(this.font.ascent * 0.7)) * this.scale;

    // Only TTF fonts supported for now
    if (this.font.type !== 'TrueType') {
      throw new Error(`Unsupported font type: ${this.font.type}`);
    }
    this.key = `emb:${this.name}`;
  }

  override shapeText(text: string, opts?: ShapeOptions): ShapedGlyph[] {
    this.shaper ??= new TextShaper(this.font);

    return this.shaper.shape(text, opts).glyphs.map((glyph) => {
      const glyphId = this.acquireCid(glyph.glyphId, glyph.codePoints);

      return {
        glyphId,
        codePoints: glyph.codePoints,
        advance: glyph.advance * this.scale,
        ...(glyph.advanceAdjust ? { advanceAdjust: glyph.advanceAdjust * this.scale } : {}),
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
    const { fontData, glyphIdMapping } = createSubset(this.font, this.glyphIds);
    const mappedGlyphIds = this.glyphIds.map((gid) => glyphIdMapping.get(gid) ?? 0);

    return this.registerFont(context, fontData, mappedGlyphIds);
  }

  private registerFont(context: PDFContext, fontData: Uint8Array, mappedGlyphIds: number[]): PDFRef {
    const head = this.font.tables.head;
    if (!head) {
      throw new Error('Font is missing required head table');
    }
    const os2 = this.font.tables['OS/2'];
    // Compute widths array for the CIDFont
    const { widths, defaultWidth } = computeWidths(this.font, this.glyphIds);

    // Estimate StemV from usWeightClass using PDFLib's formula.
    // TrueType fonts don't store StemV directly, so we estimate it.
    // See https://stackoverflow.com/a/35543715 and
    // https://fossies.org/dox/PDFlib-Lite-7.0.5p3/ft__font_8c_source.html
    const usWeightClass = os2?.usWeightClass ?? 400;
    const stemV = Math.round(50 + (usWeightClass / 65) ** 2);

    // Build PDF structures in dependency order (leaf objects first)

    // 1. Font file stream (embedded TrueType font data)
    // Length1 is required for FontFile2 (TrueType) - it specifies the original uncompressed length
    const fontFile = PDFStream.compressed(fontData, PDFDict.of({ Length1: fontData.length }));
    const fontFileRef = context.addObject(fontFile);

    // 2. Font descriptor (references font file)
    const fontDescriptor = new PDFDict();
    fontDescriptor.set('Type', 'FontDescriptor');
    fontDescriptor.set('FontName', this.name);
    fontDescriptor.set('Flags', deriveFontFlags(this.font));
    fontDescriptor.set(
      'FontBBox',
      PDFArray.of([head.xMin, head.yMin, head.xMax, head.yMax].map((n) => Math.round(n * this.scale))),
    );
    fontDescriptor.set('ItalicAngle', this.font.tables.post?.italicAngle ?? 0);
    fontDescriptor.set('Ascent', Math.round(this.font.ascent * this.scale));
    fontDescriptor.set('Descent', Math.round(this.font.descent * this.scale));
    fontDescriptor.set('CapHeight', Math.round(this.capHeight));
    fontDescriptor.set('StemV', stemV);
    fontDescriptor.set('FontFile2', fontFileRef);
    const fontDescriptorRef = context.addObject(fontDescriptor);

    // 3. CID to GID map stream
    const cidToGidStream = createCidToGidMapStream(mappedGlyphIds);
    const cidToGidStreamRef = context.addObject(cidToGidStream);

    // 4. CIDFont dictionary (references font descriptor and CID-to-GID map)
    const cidFont = new PDFDict();
    cidFont.set('Type', 'Font');
    cidFont.set('Subtype', 'CIDFontType2');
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
    cidFont.set('CIDToGIDMap', cidToGidStreamRef);
    const cidFontRef = context.addObject(cidFont);

    // 5. ToUnicode CMap stream (for text extraction/copy-paste)
    const toUnicodeStream = createToUnicodeCMap(this.codePoints);
    const toUnicodeRef = context.addObject(toUnicodeStream);

    // 6. Type0 font dictionary (references CIDFont and ToUnicode)
    const type0Font = new PDFDict();
    type0Font.set('Type', 'Font');
    type0Font.set('Subtype', 'Type0');
    type0Font.set('BaseFont', this.name);
    type0Font.set('Encoding', 'Identity-H');
    type0Font.set('DescendantFonts', PDFArray.of([cidFontRef]));
    type0Font.set('ToUnicode', toUnicodeRef);

    return context.addObject(type0Font);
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

  private extractStyle(): FontStyle {
    // 1. Determine style from fsSelection (most authoritative)
    const os2 = this.font.tables['OS/2'];
    if (os2?.fsSelection !== undefined) {
      if (os2.fsSelection & FsSelection.OBLIQUE) {
        return 'oblique';
      }
      if (os2.fsSelection & FsSelection.ITALIC) {
        return 'italic';
      }
      // fsSelection is not authoritative when it omits, continue to other checks
    }

    // 2. Check italicAngle
    const post = this.font.tables.post;
    if (post?.italicAngle && post.italicAngle !== 0) {
      // Cannot reliably distinguish italic from oblique; italic is the safer default
      return 'italic';
    }

    // 3. Check macStyle (legacy fallback)
    const head = this.font.tables.head;
    if (head?.macStyle !== undefined && (head.macStyle & MacStyle.italic) !== 0) {
      return 'italic';
    }

    // 4. Check font name for style hints
    const name = this.font.fontName?.toLowerCase();
    if (name?.includes('oblique')) {
      return 'oblique';
    }
    if (name?.includes('italic')) {
      return 'italic';
    }

    return 'normal';
  }

  private extractWeight(): number {
    const os2 = this.font.tables['OS/2'];
    if (os2?.usWeightClass !== undefined) {
      return Math.min(1000, Math.max(1, os2.usWeightClass));
    }
    // Note: fsSelection.BOLD is not a weight metric
    return 400;
  }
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
    const hMetric = hmtx.hMetrics[glyphId];
    const width = Math.round((hMetric?.advanceWidth ?? 0) * scale);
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
 * Creates a CID to GID mapping stream.
 * Each entry is 2 bytes (16-bit GID) in big-endian format.
 */
function createCidToGidMapStream(glyphIds: number[]): PDFStream {
  const data = new Uint8Array(glyphIds.length * 2 + 2);
  const view = new DataView(data.buffer);
  for (let cid = 0; cid < glyphIds.length; cid++) {
    view.setUint16(cid * 2, glyphIds[cid], false); // big-endian
  }
  return PDFStream.compressed(data);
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
