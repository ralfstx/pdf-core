# Changelog

## Unreleased

### Fixed

- Named destinations can have names with any Unicode characters. Before,
  `write()` threw an error for names such as "Łódź". Names that differ
  only in how their accents are stored are treated as the same name.
- ICC color spaces that differ only in their `range` are no longer
  mistaken for the same color space.
- Embedded files with the same name can all be found by PDF viewers.
  Before, some viewers found only one of them.
- Text in standard fonts such as Helvetica shows accented letters and
  other characters like "€", "–", and curly quotes correctly. Before,
  they were missing or replaced by other characters, had wrong widths,
  or made `showText()` throw an error. Characters that these fonts
  cannot show are replaced with "?".

## 0.3.3 - 2026-12-27

### Fixed

- PDFs with embedded CFF fonts showed garbled text for some fonts, such
  as Inter 4.1, because PDF viewers could not load the embedded font.
  Fixed by upgrading `@ralfstx/opentype` to 0.5.1.
- PNG images that differ only in their transparency, such as black icons
  of the same size, are no longer mistaken for the same image. The same
  applies to JPEG images that differ only in the `invertCmyk` option.
- Named destinations and embedded files are sorted by name, as required
  by the PDF specification. Before, PDF viewers could fail to find them.
- Embedded files can have names with any Unicode characters. Before,
  `write()` threw an error for names such as "Łódź.xml".
- Numbers of 10 million and above with a fractional part no longer lose
  trailing zeros, e.g. `10000000.12345` was written as `1`.
- Embedded fonts that are classified as serif or script in their `OS/2`
  table are marked as such in the font descriptor.

## 0.3.2 - 2026-12-26

### Added

- `PDFEmbeddedFont` supports OpenType fonts with CFF outlines.
  Like TrueType fonts, they are embedded as a subset that contains only
  the glyphs in use. Only two cases are not supported: CID-keyed CFF
  fonts, which are mainly used for CJK scripts, and the rare glyphs
  that are built from other glyphs in a deprecated way.

### Changed

- Embedded fonts no longer include a `CIDToGIDMap` stream. The glyphs
  in the subset font are now in the order of their CIDs, so that the
  predefined `Identity` mapping can be used. This makes the PDF a
  little smaller.
- Characters that are missing in an embedded font are now extracted
  from the PDF as the replacement character (U+FFFD).
- Upgraded `@ralfstx/opentype` to 0.5.0. In text shaping, font features
  are now applied in the order defined by the font, e.g. small caps
  before ligatures.

### Fixed

- Embedded fonts are named by their PostScript name in the PDF, e.g.
  "OpenSans-Light", as required by the PDF specification, instead of
  their full name, e.g. "Open Sans Light".

## 0.3.1 - 2026-12-06

### Added

**Image resolution and orientation**

- The new `resolution` property on `PDFImage` returns the resolution
  stored in the image file in dpi, read from JFIF or EXIF data in JPEG
  files and from the `pHYs` chunk in PNG files. Values stored in metric
  units are rounded to whole dpi.
- The new `orientation` property on `PDFImage` returns the EXIF
  orientation of a JPEG image (1–8). The image data is not rotated.

## 0.3.0 - 2026-10-18

### Added

**Transparency groups and soft masks**

- The new `group` option on `PDFFormXObject` turns a form into a
  transparency group, e.g. to apply an opacity to a group of shapes.
- The new `softMask` option on `ExtGState` sets a luminosity or alpha
  soft mask defined by such a group.

**Gradient spread methods and stop opacity**

- The new `spread` option on `PDFShading.axial()` and
  `PDFShading.radial()` repeats or reflects a gradient across the new
  `bbox` of the shading.
- The new `opacity` property on `ColorStop` makes gradients
  translucent, applied with the soft mask from `opacityMask`.

### Changed

- Upgraded `@ralfstx/opentype` to 0.4.0. This improves text shaping of
  embedded fonts, e.g. stacked combining marks, marks on ligatures, and
  contextual kerning, and fixes glyph widths in monospaced fonts.
  Embedded font subsets are also smaller.
- The `style` of an embedded font is now taken only from the style
  flags in the font, as defined by the OpenType spec. The italic angle
  and the font name are no longer considered. The italic flag in the
  font descriptor follows the same logic.
- The font descriptor of embedded fonts now includes `XHeight`.
  `CapHeight` and `XHeight` are measured from the glyph outlines if the
  font does not declare them.
- `shapeText()` of embedded fonts now reports glyph advances rounded to
  whole units, matching the glyph widths written to the PDF. Measured
  text widths can change slightly.

### Fixed

- Embedded fonts declared a width of zero for glyphs beyond the
  advance widths in the `hmtx` table. This affected most glyphs of
  monospaced fonts, which PDF viewers then drew on top of each other.
- Text set in embedded fonts with combining marks that have a width in
  the font moved the following glyphs to the right. The advance of these
  marks is now compensated in the content stream.
- The `familyName` of an embedded font is now taken from the
  typographic family name (name ID 16) when present, falling back to
  the legacy family name (name ID 1). Fonts with more than four styles
  report a separate legacy family per style, e.g. `Inter Semi Bold`,
  which made the weights outside regular and bold appear as families
  of their own.

### Breaking changes

- Node.js 20 or later is required.

## 0.2.2 - 2026-08-01

### Added

**Gradient support**

- The new `PDFShading` class represents smooth gradients defined by
  color stops. Axial (linear) gradients are created with
  `PDFShading.axial()` and radial gradients with `PDFShading.radial()`.
  Gradients support multiple color stops and hard color transitions
  (stops with equal offsets), in device or ICC-based color spaces.
- The `paintShading()` method on `ContentStream` paints a shading
  across the current clipping region, e.g. onto an arbitrary path set
  as clipping path.
- The new `PDFShadingPattern` class makes a shading usable as a fill or
  stroke color via the new `setFillPattern()` and `setStrokePattern()`
  methods on `ContentStream`. An optional pattern matrix allows
  translating, scaling, rotating, or skewing the gradient independently
  of the painted shapes.

**Form XObjects**

- The new `PDFFormXObject` class represents a self-contained piece of
  content, described by its own content stream with its own resources,
  that can be drawn onto pages (or into other form XObjects) any number
  of times with the new `drawXObject()` method on `ContentStream`. The
  content is stored only once in the PDF.

**Font metrics**

- The new `capHeight` property on `PDFFont` exposes the height of flat
  capital letters above the baseline in PDF text space units (1/1000
  em), complementing the existing `ascent`, `descent`, and `lineGap`
  metrics. For embedded fonts, the value is read from the font's OS/2
  table and estimated as 70% of the ascent when not available. For
  standard fonts, the exact value from the AFM metrics is used.

### Fixed

- The constants `LineCapStyle`, `LineJoinStyle`, `TextRenderingMode`,
  and the type `FontStyle` are now exported. They appear in public
  method signatures like `setLineCap()` but were not importable before.

## 0.2.1 - 2026-05-10

### Added

- Page rotation support via the `rotation` property on `PDFPage`.
  Accepts values of 0, 90, 180, or 270 degrees.
- The `getTextWidth()` function computes the width of a shaped glyph
  run in user space units (points), given a font size. This eliminates
  the need for clients to manually sum up glyph advances.

### Fixed

- The `showPositionedText()` method now applies `xOffset` and `yOffset`
  values from the text shaper, enabling correct rendering of combining
  diacritics and other GPOS-positioned glyphs.

### Changed

- Upgraded `@ralfstx/opentype` to 0.3.0 which improves text shaping by
  adding support for font features such as mark-to-base positioning
  (combining diacritics), legacy `kern` table fallback, contextual
  substitution, and alternate substitution features.

## 0.2.0 - 2026-03-08

### Added

**Document language support**

- The `lang` property in the `PDFDocument` constructor options can be
  used to specify the document's natural language. If present, it sets
  the `Lang` entry in the document catalog.

**Support for XMP metadata**

- An XMP metadata packet is now included in the PDF, with data derived
  from Info dictionary fields (Dublin Core, XMP Basic, Adobe PDF
  namespaces).
- The `addXMPFragment()` method on `PDFDocument` can be used to add
  custom content to the XMP metadata packet. Likewise, a method
  `unsafeSetXMPMetadata()` is provided for overriding the entire XMP
  metadata packet with custom XML content.

**Support for ICC color profiles**

- The `ICCColorSpace` class represents embedded ICC profiles. ICC color
  spaces can now be added to images, used for text and graphics, and
  used as output intents. Like other resources, they are deduplicated
  and added to the document's resource dictionary during rendering.
- The `ColorSpace` type represents a PDF color space, either a device
  color space (DeviceRGB, DeviceGray, DeviceCMYK) or an ICC color space.
- The `Color` type represents a color in a specific color space.
- The `setFillColor()` and `setStrokeColor()` methods on `ContentStream`
  can now accept a `Color` object, allowing the use of ICC color spaces
  for text and graphics.
- The `colorSpace` property on `PDFImage` can be set to a `ColorSpace`
  object, allowing the use of ICC color spaces for images.
- The `addOutputIntent()` method on `PDFDocument` can be used to add
  output intents.

## 0.1.0 - 2026-01-14

First published version.

### Document creation

- Create PDF documents with configurable version (1.0–2.0, default 1.7)
- Set document metadata: title, author, subject, keywords, creator, dates
- Multi-page documents with arbitrary page sizes and orientations

### Text

- 14 standard PDF fonts (Helvetica, Times, Courier, Symbol, ZapfDingbats and variants)
- Embedded TrueType fonts with automatic subsetting
- OpenType text shaping with ligatures, kerning, and script/language support
- Text measurement via shaped glyph advances
- Text rendering modes, character/word spacing, horizontal scaling

### Images

- JPEG embedding (RGB and CMYK, with optional CMYK color inversion)
- PNG embedding (grayscale, RGB, palette; 8-bit and 16-bit)
- PNG transparency via automatic soft mask extraction

### Graphics

- Path construction: lines, rectangles, cubic Bézier curves
- Path painting: fill, stroke, fill and stroke, clipping paths
- Color spaces: DeviceRGB, DeviceGray, DeviceCMYK
- Graphics state: line width, line cap/join, dash patterns, miter limit
- Extended graphics state: opacity, blend modes, overprint
- Affine transformations: translate, scale, rotate, skew

### Navigation

- URL link annotations
- Internal link annotations with named destinations

### File attachments

- Embed arbitrary files with MIME type, description, and dates

### Output

- Deflate stream compression
- Object streams and cross-reference streams (PDF 1.5+)
- Configurable output options (compression, xref style)
