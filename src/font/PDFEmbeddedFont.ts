import { Font } from '@ralfstx/opentype';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import type { PDFRef } from '../core/PDFRef.ts';
import { FlateDecodeFilter, PDFStream } from '../core/PDFStream.ts';
import { PDFString } from '../core/PDFString.ts';
import type { PDFDocument } from '../document/PDFDocument.ts';
import { deriveFontFlags } from './FontFlags.ts';
import type { PDFFont } from './PDFFont.ts';

/**
 * Represents an font that is embedded in a PDFDocument.
 */
export class PDFEmbeddedFont implements PDFFont {
  private readonly charCodeToCidMap: Map<number, number>;
  private readonly cidToGidMap: Map<number, number>;
  private fontObjectRef: PDFRef | undefined;

  readonly font: Font;
  readonly data: Uint8Array;
  readonly scale: number;
  readonly name: string;

  constructor(data: Uint8Array) {
    this.data = data;
    this.font = Font.fromData(this.data);
    this.name = this.font.fontName ?? 'UnnamedFont';
    this.scale = 1000 / this.font.unitsPerEm;
    // Only TTF fonts supported for now
    if (this.font.type !== 'TrueType') {
      throw new Error(`Unsupported font type: ${this.font.type}`);
    }
    const { cidToGidMap, charCodeToCidMap } = this.createCidMapping();
    this.cidToGidMap = cidToGidMap;
    this.charCodeToCidMap = charCodeToCidMap;
  }

  /**
   * Encodes a Unicode text string for use in a PDF content stream with this font.
   * With Identity-H encoding, each character is encoded as a 2-byte CID (big-endian).
   * The CID corresponds to the Unicode code point of the character.
   */
  encodeText(text: string): PDFString {
    const bytes: number[] = [];
    for (const char of text) {
      const codePoint = char.codePointAt(0)!;
      const cid = this.charCodeToCidMap.get(codePoint) ?? 0;
      // Encode as 2-byte big-endian
      bytes.push((cid >> 8) & 0xff);
      bytes.push(cid & 0xff);
    }
    return PDFString.ofBytes(bytes);
  }

  _addToDocument(document: PDFDocument): PDFRef {
    return (this.fontObjectRef ??= this.registerFont(document));
  }

  private createCidMapping() {
    let nextCid = 1;
    const charCodeToCidMap = new Map<number, number>();
    const cidToGidMap = new Map<number, number>();
    for (const [codePoint, glyphId] of this.font.glyphMapping) {
      charCodeToCidMap.set(codePoint, nextCid);
      cidToGidMap.set(nextCid, glyphId);
      nextCid++;
    }
    return { cidToGidMap, charCodeToCidMap };
  }

  private registerFont(document: PDFDocument): PDFRef {
    const head = this.font.tables.head;
    if (!head) {
      throw new Error('Font is missing required head table');
    }
    const os2 = this.font.tables['OS/2'];

    // Compute widths array for the CIDFont
    const { widths, defaultWidth } = computeWidths(this.font, this.cidToGidMap);

    // Estimate StemV from usWeightClass using PDFLib's formula.
    // TrueType fonts don't store StemV directly, so we estimate it.
    // See https://stackoverflow.com/a/35543715 and
    // https://fossies.org/dox/PDFlib-Lite-7.0.5p3/ft__font_8c_source.html
    const usWeightClass = os2?.usWeightClass ?? 400;
    const stemV = Math.round(50 + (usWeightClass / 65) ** 2);

    // CapHeight: height of flat capital letters (H, I, X).
    // If not available in OS/2, estimate as 70% of ascent (a common ratio).
    const capHeight = (os2?.sCapHeight ?? Math.round(this.font.ascent * 0.7)) * this.scale;

    // Build PDF structures in dependency order (leaf objects first)

    // 1. Font file stream (embedded TrueType font data)
    const fontFile = new PDFStream(this.data, { filter: new FlateDecodeFilter() });
    // Length1 is required for FontFile2 (TrueType) - it specifies the original uncompressed length
    fontFile.dict.set('Length1', this.data.length);
    const fontFileRef = document.context.addObject(fontFile);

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
    fontDescriptor.set('CapHeight', Math.round(capHeight));
    fontDescriptor.set('StemV', stemV);
    fontDescriptor.set('FontFile2', fontFileRef);
    const fontDescriptorRef = document.context.addObject(fontDescriptor);

    // 3. CID to GID map stream
    const cidToGidStreamData = createCidToGidMapStream(this.cidToGidMap);
    const cidToGidStream = new PDFStream(cidToGidStreamData, { filter: new FlateDecodeFilter() });
    const cidToGidStreamRef = document.context.addObject(cidToGidStream);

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
    const cidFontRef = document.context.addObject(cidFont);

    // 5. ToUnicode CMap stream (for text extraction/copy-paste)
    const toUnicodeCMap = createToUnicodeCMap(this.charCodeToCidMap);
    const toUnicodeStream = new PDFStream(toUnicodeCMap, { filter: new FlateDecodeFilter() });
    const toUnicodeRef = document.context.addObject(toUnicodeStream);

    // 6. Type0 font dictionary (references CIDFont and ToUnicode)
    const type0Font = new PDFDict();
    type0Font.set('Type', 'Font');
    type0Font.set('Subtype', 'Type0');
    type0Font.set('BaseFont', this.name);
    type0Font.set('Encoding', 'Identity-H');
    type0Font.set('DescendantFonts', PDFArray.of([cidFontRef]));
    type0Font.set('ToUnicode', toUnicodeRef);

    return document.context.addObject(type0Font);
  }
}

/**
 * Computes the widths array and default width for the CIDFont.
 * Uses the format [cid [w1 w2 w3 ...]] for consecutive CIDs with different widths.
 */
function computeWidths(
  font: Font,
  cidToGidMap: ReadonlyMap<number, number>,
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

  for (const [cid, gid] of cidToGidMap) {
    const hMetric = hmtx.hMetrics[gid];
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
function createCidToGidMapStream(cidToGidMap: ReadonlyMap<number, number>): Uint8Array {
  const data = new Uint8Array(cidToGidMap.size * 2 + 2);
  const view = new DataView(data.buffer);
  for (const [cid, gid] of cidToGidMap) {
    view.setUint16(cid * 2, gid, false); // big-endian
  }
  return data;
}

/**
 * Creates a ToUnicode CMap that maps CIDs to Unicode code points.
 * This allows text extraction and copy/paste to work correctly.
 */
function createToUnicodeCMap(charCodeToCidMap: ReadonlyMap<number, number>): Uint8Array {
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

  // Sort entries by CID for consistent output
  const entries = [...charCodeToCidMap.entries()].toSorted((a, b) => a[0] - b[0]);

  // Group into chunks of 100 (PDF limit for bfchar)
  const chunkSize = 100;
  for (let i = 0; i < entries.length; i += chunkSize) {
    const chunk = entries.slice(i, i + chunkSize);
    lines.push(`${chunk.length} beginbfchar`);
    for (const [charCode, cid] of chunk) {
      const cidHex = cid.toString(16).toUpperCase().padStart(4, '0');
      const unicodeHex = toUnicodeHex(charCode);
      lines.push(`<${cidHex}> <${unicodeHex}>`);
    }
    lines.push('endbfchar');
  }

  lines.push('endcmap');
  lines.push('CMapName currentdict /CMap defineresource pop');
  lines.push('end');
  lines.push('end');

  const cmapContent = lines.join('\n');
  return new TextEncoder().encode(cmapContent);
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
