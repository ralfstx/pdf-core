import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { PDFFont } from '../font/pdf-font.ts';
import type { DocumentBuilder } from './document-builder.ts';
import { ExtGState } from './ext-gstate.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import type { WriteOptions } from './pdf-document.ts';
import { PDFImage } from './pdf-image.ts';
import type { PDFPage } from './pdf-page.ts';
import { PDFResource } from './pdf-resource.ts';
import { PDFShading } from './pdf-shading.ts';
import { PDFShadingPattern } from './pdf-shading-pattern.ts';

export class PageBuilder {
  private readonly docBuilder: DocumentBuilder;
  private readonly pageResources: Record<string, Record<string, { resource: PDFResource; name: PDFName }>>;
  private readonly resourcesDict: PDFDict;
  private readonly pageDict: PDFDict;
  readonly page: PDFPage;

  constructor(page: PDFPage, docBuilder: DocumentBuilder) {
    this.page = page;
    this.docBuilder = docBuilder;
    this.pageResources = {};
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
    this.page.contentStream.validate();
    const compress = opts?.compression?.enabled ?? true;
    const writer = new PDFWriter();
    for (const instruction of this.page.contentStream.instructions) {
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
    return compress ? PDFStream.compressed(bytes) : PDFStream.of(bytes);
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
      const resources = Object.entries(typeResources);
      if (resources.length === 0) continue;
      const resourceDict = this.resourcesDict.update(dictKey, (prev) => prev ?? new PDFDict()) as PDFDict;
      for (const [, { resource, name }] of resources) {
        const resourceRef = this.docBuilder.registerResource(resource);
        resourceDict.set(name.name, resourceRef);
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
  if (resource instanceof ExtGState) return { dictKey: 'ExtGState', prefix: 'GS' };
  if (resource instanceof PDFImage) return { dictKey: 'XObject', prefix: 'Im' };
  if (resource instanceof ICCColorSpace) return { dictKey: 'ColorSpace', prefix: 'CS' };
  if (resource instanceof PDFShading) return { dictKey: 'Shading', prefix: 'Sh' };
  if (resource instanceof PDFShadingPattern) return { dictKey: 'Pattern', prefix: 'P' };
  throw new Error(`Unsupported resource type: ${resource.constructor.name}`);
}
