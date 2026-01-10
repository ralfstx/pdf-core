import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { PDFFont } from '../font/pdf-font.ts';
import type { PDFContext } from './pdf-context.ts';
import type { PDFPage } from './pdf-page.ts';
import { PDFResource } from './pdf-resource.ts';

export class PageBuilder {
  private readonly context: PDFContext;
  private readonly catalog: PDFDict;
  private readonly pageResources: Record<string, Record<string, { resource: PDFResource; name: PDFName }>>;
  private readonly resourcesDict;
  private readonly pageDict;
  readonly page: PDFPage;

  constructor(page: PDFPage, context: PDFContext, catalog: PDFDict, parentRef: PDFRef) {
    this.page = page;
    this.context = context;
    this.catalog = catalog;
    this.pageResources = {};
    this.resourcesDict = new PDFDict();
    this.pageDict = PDFDict.of({
      Type: 'Page',
      Resources: this.resourcesDict,
      MediaBox: PDFArray.of([0, 0, this.page.width, this.page.height]),
      Parent: parentRef,
    });
  }

  build(opts?: { compress?: boolean }): PDFRef {
    const contentStream = this.createContentStream(opts);
    const contentRef = this.context.addObject(contentStream);
    this.pageDict.set('Contents', contentRef);

    this.registerResources();
    this.registerAnnotations();
    const pageRef = this.context.addObject(this.pageDict);
    this.registerDestinations(pageRef);
    return pageRef;
  }

  private createContentStream(opts?: { compress?: boolean }): PDFStream {
    const writer = new PDFWriter();
    for (const instruction of this.page.content) {
      for (const operand of instruction.operands) {
        if (operand instanceof PDFResource) {
          const resourceName = this.addResourceToPage(operand);
          resourceName.write(writer);
        } else {
          operand.write(writer);
        }
        writer.appendString(' ');
      }
      writer.appendString(instruction.operator + '\n');
    }
    const bytes = writer.getBytes();
    return opts?.compress ? PDFStream.compressed(bytes) : PDFStream.of(bytes);
  }

  private addResourceToPage(resource: PDFResource): PDFName {
    const { dictKey, prefix } = getResourceConfig(resource);
    this.pageResources[dictKey] ??= {};
    if (!this.pageResources[dictKey][resource.key]) {
      const resourceName = PDFName.of(prefix + (Object.keys(this.pageResources[dictKey]).length + 1));
      this.pageResources[dictKey][resource.key] = { resource, name: resourceName };
    }
    return this.pageResources[dictKey][resource.key].name;
  }

  private registerResources() {
    for (const [dictKey, typeResources] of Object.entries(this.pageResources)) {
      if (dictKey === 'Font') {
        const fonts = Object.entries(typeResources);
        if (fonts.length === 0) continue;
        const fontDict = this.resourcesDict.update('Font', (prev) => prev ?? new PDFDict()) as PDFDict;
        for (let idx = 0; idx < fonts.length; idx++) {
          const [, { resource, name }] = fonts[idx];
          const fontRef = resource.register(this.context);
          fontDict.set(name.name, fontRef);
        }
      }
    }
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
          ? { A: PDFDict.of({ Type: 'Action', S: 'GoTo', D: PDFString.of(link.destination) }) }
          : { A: PDFDict.of({ Type: 'Action', S: 'URI', URI: PDFString.of(link.url) }) }),
        C: PDFArray.of([]),
        F: 4, // required for PDF/A
      });
      const annotRef = this.context.addObject(annot);
      annots.push(annotRef);
    }
  }

  private registerDestinations(pageRef: PDFRef) {
    const namesDict = this.catalog.update('Names', (prev) => prev ?? PDFDict.of({})) as PDFDict;
    const destsDict = namesDict.update('Dests', (prev) => prev ?? PDFDict.of({})) as PDFDict;
    const destNamesArray = destsDict.update('Names', (prev) => prev ?? PDFArray.of([])) as PDFArray;

    for (const { name, x, y } of this.page.destinations()) {
      for (let i = 0; i < destNamesArray.size(); i += 2) {
        if ((destNamesArray.at(i) as PDFString).string === name) {
          throw new Error(`Duplicate destination name ${name}`);
        }
      }
      destNamesArray.push(PDFString.of(name));
      destNamesArray.push(PDFArray.of([pageRef, 'XYZ', x, y, null]));
    }
  }
}

function getResourceConfig(resource: PDFResource): { dictKey: string; prefix: string } {
  if (resource instanceof PDFFont) return { dictKey: 'Font', prefix: 'F' };
  throw new Error(`Unsupported resource type: ${resource.constructor.name}`);
}
