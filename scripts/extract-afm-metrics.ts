/**
 * Script to extract font metrics from AFM (Adobe Font Metrics) files
 * for the 14 standard PDF fonts.
 *
 * Obtain AFM files from https://github.com/tecnickcom/tc-font-core14-afms
 * and place them in the `vendor/tc-font-core14-afms-main` directory.
 *
 * Run with: node scripts/extract-afm-metrics.ts
 *
 * Output: src/font/standard-font-metrics.ts
 */

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const AFM_DIR = 'vendor/tc-font-core14-afms';
const OUTPUT_FILE = 'src/font/standard-font-metrics.ts';

const headerComment = `
/*
 * Font metrics for the 14 standard PDF fonts.
 *
 * Generated from Adobe PostScript® Core 14 AFM files
 * (https://github.com/tecnickcom/tc-font-core14-afms).
 *
 * The original AFM files are © Adobe Systems Incorporated and
 * distributed under their own license.
 */
`.trim();

// Glyph names for the upper half of WinAnsi, in rows of 8, by the code of the
// first glyph in the row. Codes marked as .notdef are not used in WinAnsi.
const WIN_ANSI_GLYPH_NAMES: Record<number, string> = {
  0x80: 'Euro .notdef quotesinglbase florin quotedblbase ellipsis dagger daggerdbl',
  0x88: 'circumflex perthousand Scaron guilsinglleft OE .notdef Zcaron .notdef',
  0x90: '.notdef quoteleft quoteright quotedblleft quotedblright bullet endash emdash',
  0x98: 'tilde trademark scaron guilsinglright oe .notdef zcaron Ydieresis',
  0xa0: 'space exclamdown cent sterling currency yen brokenbar section',
  0xa8: 'dieresis copyright ordfeminine guillemotleft logicalnot hyphen registered macron',
  0xb0: 'degree plusminus twosuperior threesuperior acute mu paragraph periodcentered',
  0xb8: 'cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown',
  0xc0: 'Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla',
  0xc8: 'Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis',
  0xd0: 'Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply',
  0xd8: 'Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls',
  0xe0: 'agrave aacute acircumflex atilde adieresis aring ae ccedilla',
  0xe8: 'egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis',
  0xf0: 'eth ntilde ograve oacute ocircumflex otilde odieresis divide',
  0xf8: 'oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis',
};

interface FontMetrics {
  fontName: string;
  ascender: number;
  descender: number;
  capHeight: number;
  xHeight: number;
  italicAngle: number;
  isFixedPitch: boolean;
  fontBBox: [number, number, number, number];
  // Map from character code to width, using WinAnsi codes for all fonts
  // except Symbol and ZapfDingbats, which use their built-in encoding
  widths: Map<number, number>;
  // Default width for missing glyphs
  defaultWidth: number;
}

async function main(): Promise<void> {
  const allMetrics = new Map<string, FontMetrics>();

  // Process fonts in a specific order for consistent output
  const fontOrder = [
    'Courier',
    'Courier-Bold',
    'Courier-Oblique',
    'Courier-BoldOblique',
    'Helvetica',
    'Helvetica-Bold',
    'Helvetica-Oblique',
    'Helvetica-BoldOblique',
    'Times-Roman',
    'Times-Bold',
    'Times-Italic',
    'Times-BoldItalic',
    'Symbol',
    'ZapfDingbats',
  ];

  for (const fontName of fontOrder) {
    const fileName = `${fontName}.afm`;
    const content = await readFile(join(AFM_DIR, fileName), 'utf-8');
    const metrics = parseAFM(content);
    allMetrics.set(fontName, metrics);

    console.log(
      `  ${fontName}: ${metrics.widths.size} glyphs, ascender=${metrics.ascender}, descender=${metrics.descender}`,
    );
  }

  const output = generateTypeScript(allMetrics);
  await writeFile(OUTPUT_FILE, output);
  console.log(`\nGenerated ${OUTPUT_FILE}`);
}

function parseAFM(content: string): FontMetrics {
  const lines = content.split('\n');

  let fontName = '';
  let ascender = 0;
  let descender = 0;
  let capHeight = 0;
  let xHeight = 0;
  let italicAngle = 0;
  let isFixedPitch = false;
  let fontBBox: [number, number, number, number] = [0, 0, 0, 0];
  const builtInWidths = new Map<number, number>();
  const widthsByName = new Map<string, number>();

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('FontName ')) {
      fontName = trimmed.split(' ')[1];
    } else if (trimmed.startsWith('Ascender ')) {
      ascender = parseInt(trimmed.split(' ')[1], 10);
    } else if (trimmed.startsWith('Descender ')) {
      descender = parseInt(trimmed.split(' ')[1], 10);
    } else if (trimmed.startsWith('CapHeight ')) {
      capHeight = parseInt(trimmed.split(' ')[1], 10);
    } else if (trimmed.startsWith('XHeight ')) {
      xHeight = parseInt(trimmed.split(' ')[1], 10);
    } else if (trimmed.startsWith('ItalicAngle ')) {
      italicAngle = parseFloat(trimmed.split(' ')[1]);
    } else if (trimmed.startsWith('IsFixedPitch ')) {
      isFixedPitch = trimmed.split(' ')[1].toLowerCase() === 'true';
    } else if (trimmed.startsWith('FontBBox ')) {
      const parts = trimmed.split(/\s+/);
      fontBBox = [parseInt(parts[1], 10), parseInt(parts[2], 10), parseInt(parts[3], 10), parseInt(parts[4], 10)];
    } else if (trimmed.startsWith('C ')) {
      // Character metrics line: C 65 ; WX 667 ; N A ; B 14 0 654 718 ;
      const charCodeMatch = trimmed.match(/^C\s+(-?\d+)/);
      const widthMatch = trimmed.match(/WX\s+(\d+)/);
      const nameMatch = trimmed.match(/;\s+N\s+(\w+)/);

      if (charCodeMatch && widthMatch && nameMatch) {
        const charCode = parseInt(charCodeMatch[1], 10);
        const width = parseInt(widthMatch[1], 10);

        widthsByName.set(nameMatch[1], width);

        // Only include glyphs with valid character codes (skip C -1)
        if (charCode >= 0) {
          builtInWidths.set(charCode, width);
        }
      }
    }
  }

  const isSymbolic = fontName === 'Symbol' || fontName === 'ZapfDingbats';
  const widths = isSymbolic ? builtInWidths : getWinAnsiWidths(builtInWidths, widthsByName);

  // Default width: use space width if available, otherwise 500
  const spaceWidth = widths.get(32);
  const defaultWidth = spaceWidth ?? 500;

  return {
    fontName,
    ascender,
    descender,
    capHeight,
    xHeight,
    italicAngle,
    isFixedPitch,
    fontBBox,
    widths,
    defaultWidth,
  };
}

function getWinAnsiWidths(builtInWidths: Map<number, number>, widthsByName: Map<string, number>): Map<number, number> {
  const widthOf = (name: string): number => {
    const width = widthsByName.get(name);
    if (width === undefined) throw new Error(`Missing glyph: ${name}`);
    return width;
  };
  // In the ASCII range, WinAnsi differs from the built-in encoding only in the quotes
  const widths = new Map([...builtInWidths].filter(([code]) => code < 0x80));
  widths.set(0x27, widthOf('quotesingle'));
  widths.set(0x60, widthOf('grave'));
  for (const [rowCode, names] of Object.entries(WIN_ANSI_GLYPH_NAMES)) {
    names.split(' ').forEach((name, index) => {
      if (name !== '.notdef') widths.set(Number(rowCode) + index, widthOf(name));
    });
  }
  return widths;
}

function generateTypeScript(metrics: Map<string, FontMetrics>): string {
  const lines: string[] = [];

  lines.push(headerComment);
  lines.push('');
  lines.push('export type StandardFontMetrics = {');
  lines.push('  /** Font ascender in PDF text units (1/1000 em) */');
  lines.push('  ascender: number;');
  lines.push('  /** Font descender in PDF text units (1/1000 em), typically negative */');
  lines.push('  descender: number;');
  lines.push('  /** Cap height in PDF text units (1/1000 em) */');
  lines.push('  capHeight: number;');
  lines.push('  /** x-height in PDF text units (1/1000 em) */');
  lines.push('  xHeight: number;');
  lines.push('  /** Italic angle in degrees (0 for upright fonts) */');
  lines.push('  italicAngle: number;');
  lines.push('  /** Whether this is a fixed-pitch (monospace) font */');
  lines.push('  isFixedPitch: boolean;');
  lines.push('  /** Font bounding box [llx, lly, urx, ury] */');
  lines.push('  fontBBox: [number, number, number, number];');
  lines.push('  /** Default width for missing glyphs */');
  lines.push('  defaultWidth: number;');
  lines.push('  /** Glyph widths by character code (WinAnsi, or built-in for symbolic fonts) */');
  lines.push('  widths: Record<number, number>;');
  lines.push('};');
  lines.push('');

  lines.push('export const STANDARD_FONT_METRICS: Record<string, StandardFontMetrics> = {');

  for (const [fontName, m] of metrics) {
    lines.push(`  ${fontName.includes('-') ? `'${fontName}'` : fontName}: {`);
    lines.push(`    ascender: ${m.ascender},`);
    lines.push(`    descender: ${m.descender},`);
    lines.push(`    capHeight: ${m.capHeight},`);
    lines.push(`    xHeight: ${m.xHeight},`);
    lines.push(`    italicAngle: ${m.italicAngle},`);
    lines.push(`    isFixedPitch: ${m.isFixedPitch},`);
    lines.push(`    fontBBox: [${m.fontBBox.join(', ')}],`);
    lines.push(`    defaultWidth: ${m.defaultWidth},`);
    lines.push('    widths: {');

    // Sort widths by character code for consistency
    const sortedWidths = [...m.widths.entries()].sort((a, b) => a[0] - b[0]);
    for (const [charCode, width] of sortedWidths) {
      lines.push(`      ${charCode}: ${width},`);
    }

    lines.push('    } as const,');
    lines.push('  } as const,');
  }

  lines.push('} as const;');
  lines.push('');

  return lines.join('\n');
}

main().catch(console.error);
