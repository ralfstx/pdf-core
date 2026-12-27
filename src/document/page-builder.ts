import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import type { DocumentBuilder } from './document-builder.ts';
import type { WriteOptions } from './pdf-document.ts';
import type { PDFPage } from './pdf-page.ts';
import { ResourceTable } from './resource-table.ts';

export class PageBuilder {
  private readonly docBuilder: DocumentBuilder;
  private readonly resourceTable: ResourceTable;
  private readonly resourcesDict: PDFDict;
  private readonly pageDict: PDFDict;
  readonly page: PDFPage;

  constructor(page: PDFPage, docBuilder: DocumentBuilder) {
    this.page = page;
    this.docBuilder = docBuilder;
    this.resourceTable = new ResourceTable();
    this.resourcesDict = new PDFDict();
    this.pageDict = PDFDict.of({
      Type: 'Page',
      Resources: this.resourcesDict,
      MediaBox: PDFArray.of([0, 0, this.page.width, this.page.height]),
      Parent: docBuilder.catalog.get('Pages'),
    });
    if (this.page.rotation) {
      this.pageDict.set('Rotate', this.page.rotation);
    }
  }

  build(opts?: WriteOptions): PDFRef {
    const contentStream = this.createContentStream(opts);
    const contentRef = this.docBuilder.context.addObject(contentStream);
    this.pageDict.set('Contents', contentRef);

    this.registerResources();
    this.registerAnnotations();
    const pageRef = this.docBuilder.context.addObject(this.pageDict);
    this.registerDestinations(pageRef);
    return pageRef;
  }

  private createContentStream(opts?: WriteOptions): PDFStream {
    const compress = opts?.compression?.enabled ?? true;
    const bytes = this.resourceTable.serializeContentStream(this.page.contentStream);
    return compress ? PDFStream.compressed(bytes) : PDFStream.of(bytes);
  }

  private registerResources() {
    this.resourceTable.fillResourcesDict(this.resourcesDict, this.docBuilder.context);
  }

  private registerAnnotations() {
    const links = [...this.page.links()];
    if (links.length === 0) return;

    const annots = this.pageDict.update('Annots', (prev) => prev ?? PDFArray.of([])) as PDFArray;

    for (const link of links) {
      const annot = PDFDict.of({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: PDFArray.of([link.x, link.y, link.x + link.width, link.y + link.height]),
        ...(link.type === 'destination'
          ? { A: PDFDict.of({ Type: 'Action', S: 'GoTo', D: encodeDestinationName(link.destination) }) }
          : { A: PDFDict.of({ Type: 'Action', S: 'URI', URI: PDFString.of(link.url) }) }),
        C: PDFArray.of([]),
        F: 4, // required for PDF/A
      });
      const annotRef = this.docBuilder.context.addObject(annot);
      annots.push(annotRef);
    }
  }

  private registerDestinations(pageRef: PDFRef) {
    const destinations = [...this.page.destinations()];
    if (destinations.length === 0) return;

    const namesDict = this.docBuilder.catalog.update('Names', (prev) => prev ?? PDFDict.of({})) as PDFDict;
    const destsDict = namesDict.update('Dests', (prev) => prev ?? PDFDict.of({})) as PDFDict;
    const destNamesArray = destsDict.update('Names', (prev) => prev ?? PDFArray.of([])) as PDFArray;

    for (const { name, x, y } of destinations) {
      destNamesArray.push(encodeDestinationName(name));
      destNamesArray.push(PDFArray.of([pageRef, 'XYZ', x, y, null]));
    }
  }
}

/**
 * Encodes the name of a destination. Links find their destination by
 * comparing the bytes of the name, so both must use the same encoding.
 */
function encodeDestinationName(name: string): PDFString {
  const normalized = normalizeDestinationName(name);
  // Keep Latin-1 names as they are, so that they can also be used from outside, e.g. in URLs
  return /[\u{100}-\u{10ffff}]/u.test(normalized) ? PDFString.unicode(normalized) : PDFString.of(normalized);
}

/**
 * Accents can be part of a character or follow it as a separate one.
 * Names that differ only in this look the same, so treat them as equal.
 */
export function normalizeDestinationName(name: string): string {
  return name.normalize('NFC');
}
