import { PDFDict } from '../core/pdf-dict.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { formatISO8601Date } from '../core/utils.ts';
import type { DocumentBuilder } from './document-builder.ts';
import type { PDFDocumentInfo } from './pdf-document.ts';

/**
 * A fragment representing a single RDF description scoped to one namespace,
 * to be merged into the document's XMP metadata.
 */
export type XMPFragment = {
  /** The namespace URI (e.g., 'http://example.com/ns/custom/1.0/'). */
  readonly namespaceUri: string;

  /** The namespace prefix used in the XML content (e.g., 'custom'). */
  readonly prefix: string;

  /** Raw XML content to place inside the rdf:Description element. */
  readonly unsafeInnerXML: string;
};

/**
 * Generates a complete XMP metadata XML string from document info and
 * optional custom fragments.
 *
 * The generated XMP follows the XMP specification with proper namespace
 * declarations and RDF structure. Info dictionary values are mapped to
 * their standard XMP equivalents in Dublin Core, XMP Basic, and Adobe
 * PDF namespaces.
 */
export function generateXMP(info: PDFDocumentInfo, fragments?: readonly XMPFragment[]): string {
  const nsMap = new Map<string, string>([
    ['dc', 'http://purl.org/dc/elements/1.1/'],
    ['xmp', 'http://ns.adobe.com/xap/1.0/'],
    ['pdf', 'http://ns.adobe.com/pdf/1.3/'],
  ]);
  if (fragments) {
    for (const fragment of fragments) {
      validateFragment(fragment);
      const existing = nsMap.get(fragment.prefix);
      if (existing !== undefined && existing !== fragment.namespaceUri) {
        throw new Error(
          `Namespace prefix "${fragment.prefix}" is already bound to "${existing}", cannot rebind to "${fragment.namespaceUri}"`,
        );
      }
      nsMap.set(fragment.prefix, fragment.namespaceUri);
    }
  }
  const namespaces = [...nsMap].map(([prefix, uri]) => `xmlns:${prefix}="${escapeXml(uri)}"`);

  const properties: string[] = [];

  if (info.title !== undefined) {
    properties.push(buildRdfAlt('dc:title', info.title));
  }
  if (info.author !== undefined) {
    properties.push(buildRdfSeq('dc:creator', info.author));
  }
  if (info.subject !== undefined) {
    properties.push(buildRdfAlt('dc:description', info.subject));
  }
  if (info.keywords !== undefined) {
    properties.push(buildSimpleElement('pdf:Keywords', info.keywords));
  }
  if (info.creator !== undefined) {
    properties.push(buildSimpleElement('xmp:CreatorTool', info.creator));
  }
  if (info.producer !== undefined) {
    properties.push(buildSimpleElement('pdf:Producer', info.producer));
  }
  if (info.creationDate instanceof Date) {
    properties.push(buildSimpleElement('xmp:CreateDate', formatISO8601Date(info.creationDate)));
  }
  const modDate = info.modDate instanceof Date ? info.modDate : new Date();
  properties.push(buildSimpleElement('xmp:ModifyDate', formatISO8601Date(modDate)));

  if (fragments) {
    for (const fragment of fragments) {
      properties.push(fragment.unsafeInnerXML);
    }
  }

  const nsAttrs = namespaces.map((ns) => `\n      ${ns}`).join('');
  const body = properties.map((p) => indent(p, 6)).join('\n');

  return [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    `    <rdf:Description rdf:about=""${nsAttrs}>`,
    body,
    '    </rdf:Description>',
    '  </rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n');
}

/**
 * Registers an XMP metadata stream in the document catalog.
 *
 * The XMP content is stored as-is in an uncompressed stream, as required
 * by the PDF specification (metadata must be readable by simple text tools).
 *
 * @param xmp - The XMP XML string to embed.
 * @param docBuilder - The document builder to register the stream in.
 */
export function registerXMPMetadata(xmp: string, docBuilder: DocumentBuilder): void {
  const xmpBytes = new TextEncoder().encode(xmp);

  // MUST use an uncompressed stream, as required by the PDF spec
  const metadataStream = PDFStream.of(
    xmpBytes,
    PDFDict.of({
      Type: 'Metadata',
      Subtype: 'XML',
    }),
  );

  const metadataRef = docBuilder.context.addObject(metadataStream);
  docBuilder.catalog.set('Metadata', metadataRef);
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildRdfAlt(tag: string, value: string): string {
  return [
    // linter: do not collapse
    `<${tag}>`,
    '  <rdf:Alt>',
    `    <rdf:li xml:lang="x-default">${escapeXml(value)}</rdf:li>`,
    '  </rdf:Alt>',
    `</${tag}>`,
  ].join('\n');
}

function buildRdfSeq(tag: string, value: string): string {
  return [
    // linter: do not collapse
    `<${tag}>`,
    '  <rdf:Seq>',
    `    <rdf:li>${escapeXml(value)}</rdf:li>`,
    '  </rdf:Seq>',
    `</${tag}>`,
  ].join('\n');
}

function buildSimpleElement(tag: string, value: string): string {
  return `<${tag}>${escapeXml(value)}</${tag}>`;
}

function indent(text: string, spaces: number): string {
  const prefix = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

function validateFragment(fragment: XMPFragment): void {
  if (!fragment.prefix || !/^[a-zA-Z][\w.-]*$/.test(fragment.prefix)) {
    throw new Error(`Invalid XMP fragment prefix: "${fragment.prefix}"`);
  }
  if (!fragment.namespaceUri) {
    throw new Error('XMP fragment namespaceUri must not be empty');
  }
  if (!fragment.unsafeInnerXML.trim()) {
    throw new Error('XMP fragment unsafeInnerXML must not be empty');
  }
}

