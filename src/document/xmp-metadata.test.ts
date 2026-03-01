import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PDFName } from '../core/pdf-name.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { DocumentBuilder } from './document-builder.ts';
import { PDFDocument } from './pdf-document.ts';
import { generateXMP, registerXMPMetadata } from './xmp-metadata.ts';

const sampleXMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF/></x:xmpmeta>';

describe('registerXMPMetadata', () => {
  it('adds metadata stream to context', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const sizeBefore = docBuilder.context.size;

    registerXMPMetadata(sampleXMP, docBuilder);

    expect(docBuilder.context.size).toBe(sizeBefore + 1);
  });

  it('sets Metadata entry on catalog', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);

    registerXMPMetadata(sampleXMP, docBuilder);

    expect(docBuilder.catalog.get('Metadata')).toBeDefined();
  });

  it('creates stream with Type Metadata and Subtype XML', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);

    registerXMPMetadata(sampleXMP, docBuilder);

    const metadataRef = docBuilder.catalog.get('Metadata');
    const metadataStream = docBuilder.context.getObject(metadataRef as PDFRef) as PDFStream;
    expect(metadataStream).toBeInstanceOf(PDFStream);
    expect(metadataStream.dict.get('Type')).toEqual(PDFName.of('Metadata'));
    expect(metadataStream.dict.get('Subtype')).toEqual(PDFName.of('XML'));
  });

  it('does not compress the metadata stream', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);

    registerXMPMetadata(sampleXMP, docBuilder);

    const metadataRef = docBuilder.catalog.get('Metadata');
    const metadataStream = docBuilder.context.getObject(metadataRef as PDFRef) as PDFStream;
    expect(metadataStream.dict.get('Filter')).toBeUndefined();
  });

  it('stores the XMP string as UTF-8 stream content', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);

    registerXMPMetadata(sampleXMP, docBuilder);

    const metadataRef = docBuilder.catalog.get('Metadata');
    const metadataStream = docBuilder.context.getObject(metadataRef as PDFRef) as PDFStream;
    const content = new TextDecoder().decode(metadataStream.content);
    expect(content).toBe(sampleXMP);
  });
});

describe('generateXMP', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-01T12:00:00Z'));
    vi.stubEnv('TZ', 'UTC');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describe('structure', () => {
    it('includes xpacket processing instructions', () => {
      const xmp = generateXMP({});

      expect(xmp).toMatch(/^<\?xpacket begin="\uFEFF"/);
      expect(xmp).toMatch(/<\?xpacket end="w"\?>$/);
    });

    it('includes x:xmpmeta wrapper', () => {
      const xmp = generateXMP({});

      expect(xmp).toContain('<x:xmpmeta xmlns:x="adobe:ns:meta/">');
      expect(xmp).toContain('</x:xmpmeta>');
    });

    it('includes rdf:RDF element', () => {
      const xmp = generateXMP({});

      expect(xmp).toContain('<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">');
      expect(xmp).toContain('</rdf:RDF>');
    });

    it('includes rdf:Description with standard namespace declarations', () => {
      const xmp = generateXMP({});

      expect(xmp).toContain('xmlns:dc="http://purl.org/dc/elements/1.1/"');
      expect(xmp).toContain('xmlns:xmp="http://ns.adobe.com/xap/1.0/"');
      expect(xmp).toContain('xmlns:pdf="http://ns.adobe.com/pdf/1.3/"');
    });
  });

  describe('info field mapping', () => {
    it('maps title to dc:title with rdf:Alt', () => {
      const xmp = generateXMP({ title: 'My Document' });

      expect(xmp).toContain('<dc:title>');
      expect(xmp).toContain('<rdf:Alt>');
      expect(xmp).toContain('<rdf:li xml:lang="x-default">My Document</rdf:li>');
      expect(xmp).toContain('</rdf:Alt>');
      expect(xmp).toContain('</dc:title>');
    });

    it('maps author to dc:creator with rdf:Seq', () => {
      const xmp = generateXMP({ author: 'John Doe' });

      expect(xmp).toContain('<dc:creator>');
      expect(xmp).toContain('<rdf:Seq>');
      expect(xmp).toContain('<rdf:li>John Doe</rdf:li>');
      expect(xmp).toContain('</rdf:Seq>');
      expect(xmp).toContain('</dc:creator>');
    });

    it('maps subject to dc:description with rdf:Alt', () => {
      const xmp = generateXMP({ subject: 'A test subject' });

      expect(xmp).toContain('<dc:description>');
      expect(xmp).toContain('<rdf:li xml:lang="x-default">A test subject</rdf:li>');
      expect(xmp).toContain('</dc:description>');
    });

    it('maps keywords to pdf:Keywords', () => {
      const xmp = generateXMP({ keywords: 'pdf, test, metadata' });

      expect(xmp).toContain('<pdf:Keywords>pdf, test, metadata</pdf:Keywords>');
    });

    it('maps creator to xmp:CreatorTool', () => {
      const xmp = generateXMP({ creator: 'My App' });

      expect(xmp).toContain('<xmp:CreatorTool>My App</xmp:CreatorTool>');
    });

    it('maps producer to pdf:Producer', () => {
      const xmp = generateXMP({ producer: 'pdf-core' });

      expect(xmp).toContain('<pdf:Producer>pdf-core</pdf:Producer>');
    });

    it('maps creationDate to xmp:CreateDate in ISO 8601', () => {
      const xmp = generateXMP({ creationDate: new Date('2025-06-15T10:30:45Z') });

      expect(xmp).toContain('<xmp:CreateDate>2025-06-15T10:30:45Z</xmp:CreateDate>');
    });

    it('maps modDate to xmp:ModifyDate in ISO 8601', () => {
      const xmp = generateXMP({ modDate: new Date('2025-12-25T08:00:00Z') });

      expect(xmp).toContain('<xmp:ModifyDate>2025-12-25T08:00:00Z</xmp:ModifyDate>');
    });

    it('auto-sets xmp:ModifyDate to now when modDate is absent', () => {
      const xmp = generateXMP({ title: 'Test' });

      expect(xmp).toContain('<xmp:ModifyDate>2025-01-01T12:00:00Z</xmp:ModifyDate>');
    });
  });

  describe('omission of undefined fields', () => {
    it('omits dc:title when title is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('dc:title');
    });

    it('omits dc:creator when author is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('dc:creator');
    });

    it('omits dc:description when subject is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('dc:description');
    });

    it('omits pdf:Keywords when keywords is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('pdf:Keywords');
    });

    it('omits xmp:CreatorTool when creator is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('xmp:CreatorTool');
    });

    it('omits pdf:Producer when producer is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('pdf:Producer');
    });

    it('omits xmp:CreateDate when creationDate is undefined', () => {
      const xmp = generateXMP({});

      expect(xmp).not.toContain('xmp:CreateDate');
    });
  });

  describe('XML escaping', () => {
    it('escapes ampersands in text values', () => {
      const xmp = generateXMP({ title: 'A & B' });

      expect(xmp).toContain('A &amp; B');
    });

    it('escapes angle brackets in text values', () => {
      const xmp = generateXMP({ title: '<tag>' });

      expect(xmp).toContain('&lt;tag&gt;');
    });

    it('escapes quotes in text values', () => {
      const xmp = generateXMP({ title: 'He said "hello"' });

      expect(xmp).toContain('He said &quot;hello&quot;');
    });
  });

  describe('invalid dates', () => {
    it('throws on invalid creationDate', () => {
      expect(() => generateXMP({ creationDate: new Date('invalid') })).toThrow(/Invalid Date/);
    });

    it('throws on invalid modDate', () => {
      expect(() => generateXMP({ modDate: new Date('invalid') })).toThrow(/Invalid Date/);
    });
  });

  describe('fragments', () => {
    it('includes fragment namespace declaration', () => {
      const xmp = generateXMP({}, [
        { namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '<ex:Foo>bar</ex:Foo>' },
      ]);

      expect(xmp).toContain('xmlns:ex="http://example.com/ns/"');
    });

    it('includes fragment content in rdf:Description', () => {
      const xmp = generateXMP({}, [
        { namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '<ex:Foo>bar</ex:Foo>' },
      ]);

      expect(xmp).toContain('<ex:Foo>bar</ex:Foo>');
    });

    it('merges multiple fragments', () => {
      const xmp = generateXMP({}, [
        { namespaceUri: 'http://example.com/ns1/', prefix: 'ns1', unsafeInnerXML: '<ns1:A>1</ns1:A>' },
        { namespaceUri: 'http://example.com/ns2/', prefix: 'ns2', unsafeInnerXML: '<ns2:B>2</ns2:B>' },
      ]);

      expect(xmp).toContain('xmlns:ns1="http://example.com/ns1/"');
      expect(xmp).toContain('xmlns:ns2="http://example.com/ns2/"');
      expect(xmp).toContain('<ns1:A>1</ns1:A>');
      expect(xmp).toContain('<ns2:B>2</ns2:B>');
    });

    it('deduplicates namespace when fragment reuses a built-in prefix', () => {
      const xmp = generateXMP({}, [
        {
          namespaceUri: 'http://purl.org/dc/elements/1.1/',
          prefix: 'dc',
          unsafeInnerXML: '<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">CC0</rdf:li></rdf:Alt></dc:rights>',
        },
      ]);

      const matches = xmp.match(/xmlns:dc=/g);
      expect(matches).toHaveLength(1);
    });

    it('deduplicates namespace when multiple fragments share a prefix', () => {
      const xmp = generateXMP({}, [
        { namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '<ex:A>1</ex:A>' },
        { namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '<ex:B>2</ex:B>' },
      ]);

      const matches = xmp.match(/xmlns:ex=/g);
      expect(matches).toHaveLength(1);
    });

    it('combines info properties with fragment content', () => {
      const xmp = generateXMP({ title: 'My Doc' }, [
        { namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '<ex:Custom>value</ex:Custom>' },
      ]);

      expect(xmp).toContain('<dc:title>');
      expect(xmp).toContain('My Doc');
      expect(xmp).toContain('<ex:Custom>value</ex:Custom>');
    });

    it('throws when fragment reuses a built-in prefix with a different URI', () => {
      expect(() =>
        generateXMP({}, [
          { namespaceUri: 'http://example.com/other/', prefix: 'dc', unsafeInnerXML: '<dc:Foo>x</dc:Foo>' },
        ]),
      ).toThrow(/prefix "dc" is already bound/);
    });

    it('throws when two fragments use the same prefix with different URIs', () => {
      expect(() =>
        generateXMP({}, [
          { namespaceUri: 'http://example.com/ns1/', prefix: 'ex', unsafeInnerXML: '<ex:A>1</ex:A>' },
          { namespaceUri: 'http://example.com/ns2/', prefix: 'ex', unsafeInnerXML: '<ex:B>2</ex:B>' },
        ]),
      ).toThrow(/prefix "ex" is already bound/);
    });

    it('throws on empty prefix', () => {
      expect(() =>
        generateXMP({}, [{ namespaceUri: 'http://example.com/ns/', prefix: '', unsafeInnerXML: '<x>y</x>' }]),
      ).toThrow(/Invalid XMP fragment prefix/);
    });

    it('throws on invalid prefix', () => {
      expect(() =>
        generateXMP({}, [{ namespaceUri: 'http://example.com/ns/', prefix: '1abc', unsafeInnerXML: '<x>y</x>' }]),
      ).toThrow(/Invalid XMP fragment prefix/);
    });

    it('throws on empty namespaceUri', () => {
      expect(() => generateXMP({}, [{ namespaceUri: '', prefix: 'ex', unsafeInnerXML: '<ex:Foo>x</ex:Foo>' }])).toThrow(
        /namespaceUri must not be empty/,
      );
    });

    it('throws on empty unsafeInnerXML', () => {
      expect(() =>
        generateXMP({}, [{ namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '' }]),
      ).toThrow(/unsafeInnerXML must not be empty/);
    });

    it('throws on whitespace-only unsafeInnerXML', () => {
      expect(() =>
        generateXMP({}, [{ namespaceUri: 'http://example.com/ns/', prefix: 'ex', unsafeInnerXML: '   ' }]),
      ).toThrow(/unsafeInnerXML must not be empty/);
    });

    it('produces a complete XMP packet with info properties and fragments', () => {
      const xmp = generateXMP(
        {
          title: 'Annual Report',
          author: 'Jane Smith',
          creator: 'ReportGen',
          creationDate: new Date('2025-03-10T09:00:00Z'),
          modDate: new Date('2025-03-10T09:00:00Z'),
        },
        [
          {
            namespaceUri: 'http://ns.adobe.com/pdfx/1.3/',
            prefix: 'pdfx',
            unsafeInnerXML: '<pdfx:Company>Acme Corp</pdfx:Company>',
          },
          {
            namespaceUri: 'http://ns.adobe.com/pdfx/1.3/',
            prefix: 'pdfx',
            unsafeInnerXML: [
              '<pdfx:Department>',
              '  <rdf:Alt>',
              '    <rdf:li xml:lang="x-default">Finance</rdf:li>',
              '  </rdf:Alt>',
              '</pdfx:Department>',
            ].join('\n'),
          },
        ],
      );

      const expected = [
        '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
        '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
        '  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
        '    <rdf:Description rdf:about=""',
        '      xmlns:dc="http://purl.org/dc/elements/1.1/"',
        '      xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
        '      xmlns:pdf="http://ns.adobe.com/pdf/1.3/"',
        '      xmlns:pdfx="http://ns.adobe.com/pdfx/1.3/">',
        '      <dc:title>',
        '        <rdf:Alt>',
        '          <rdf:li xml:lang="x-default">Annual Report</rdf:li>',
        '        </rdf:Alt>',
        '      </dc:title>',
        '      <dc:creator>',
        '        <rdf:Seq>',
        '          <rdf:li>Jane Smith</rdf:li>',
        '        </rdf:Seq>',
        '      </dc:creator>',
        '      <xmp:CreatorTool>ReportGen</xmp:CreatorTool>',
        '      <xmp:CreateDate>2025-03-10T09:00:00Z</xmp:CreateDate>',
        '      <xmp:ModifyDate>2025-03-10T09:00:00Z</xmp:ModifyDate>',
        '      <pdfx:Company>Acme Corp</pdfx:Company>',
        '      <pdfx:Department>',
        '        <rdf:Alt>',
        '          <rdf:li xml:lang="x-default">Finance</rdf:li>',
        '        </rdf:Alt>',
        '      </pdfx:Department>',
        '    </rdf:Description>',
        '  </rdf:RDF>',
        '</x:xmpmeta>',
        '<?xpacket end="w"?>',
      ].join('\n');

      expect(xmp).toBe(expected);
    });
  });
});
