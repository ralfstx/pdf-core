import type { Font } from 'fontkit';

// From the PDF 1.7 spec, section 5.7.1 Font Descriptor Flags
const bitFlags = {
  fixedPitch: 1, // All glyphs have the same width
  serif: 2, // Glyphs have serifs
  symbolic: 3, // Font contains glyphs outside the Adobe standard Latin character set
  script: 4, // Glyphs resemble cursive handwriting
  nonsymbolic: 6, // Font uses the Adobe standard Latin character set or a subset of it
  italic: 7, // Glyphs have dominant vertical strokes that are slanted
  allCap: 17, // Font contains no lowercase letters
  smallCap: 18, // Lowercase letters resemble the corresponding uppercase letters
  forceBold: 19, // Glyphs should be painted with bold rendering even at very small sizes
};

export function deriveFontFlags(font: Font): number {
  let flags = 0;
  const flipBit = (bit: number) => {
    flags |= 1 << (bit - 1);
  };
  // Assume the font does not use the Adobe standard Latin character set
  flipBit(bitFlags.symbolic);
  // post table is not exposed in fontkit types
  // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
  if ((font as any).post?.isFixedPitch) flipBit(bitFlags.fixedPitch);
  // https://learn.microsoft.com/en-us/typography/opentype/spec/ibmfc#sfamilyclass
  const familyClass = font['OS/2']?.sFamilyClass ?? 0;
  if (1 <= familyClass && familyClass <= 7) flipBit(bitFlags.serif);
  if (familyClass === 10) flipBit(bitFlags.script);
  // head table is not exposed in fontkit types
  // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
  if ((font as any).head?.macStyle?.italic) flipBit(bitFlags.italic);
  return flags;
}
