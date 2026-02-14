# Changelog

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
