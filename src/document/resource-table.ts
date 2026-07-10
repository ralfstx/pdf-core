import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { PDFFont } from '../font/pdf-font.ts';
import type { ContentStream } from './content-stream.ts';
import { ExtGState } from './ext-gstate.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFFormXObject } from './pdf-form-xobject.ts';
import { PDFImage } from './pdf-image.ts';
import { PDFResource } from './pdf-resource.ts';
import { PDFShading } from './pdf-shading.ts';
import { PDFShadingPattern } from './pdf-shading-pattern.ts';

/**
 * Collects the resources used in a content stream, assigning a local
 * name to each resource, and builds the corresponding resource
 * dictionary. Used for the resources of a page or form XObject.
 */
export class ResourceTable {
  private readonly resources: Record<string, Record<string, { resource: PDFResource; name: PDFName }>> = {};

  /**
   * Serializes the instructions of a content stream, replacing resource
   * operands with their local names and adding the resources to this
   * table.
   */
  serializeContentStream(contentStream: ContentStream): Uint8Array {
    contentStream.validate();
    const writer = new PDFWriter();
    for (const instruction of contentStream.instructions) {
      for (const operand of instruction.operands) {
        if (operand instanceof PDFResource) {
          this.nameFor(operand).write(writer);
        } else {
          operand.write(writer);
        }
        writer.appendString(' ');
      }
      writer.appendString(instruction.operator + '\n');
    }
    return writer.getBytes();
  }

  /**
   * Returns the local name for the given resource, assigning a new name
   * when the resource is seen for the first time.
   */
  nameFor(resource: PDFResource): PDFName {
    const { dictKey, prefix } = getResourceConfig(resource);
    this.resources[dictKey] ??= {};
    if (!this.resources[dictKey][resource.key]) {
      const resourceName = PDFName.of(prefix + (Object.keys(this.resources[dictKey]).length + 1));
      this.resources[dictKey][resource.key] = { resource, name: resourceName };
    }
    return this.resources[dictKey][resource.key].name;
  }

  /**
   * Returns the keys of all resources collected in this table.
   */
  resourceKeys(): string[] {
    return Object.values(this.resources).flatMap((typeResources) => Object.keys(typeResources));
  }

  /**
   * Registers all collected resources in the given context and adds
   * entries for them to the given resource dictionary.
   */
  fillResourcesDict(resourcesDict: PDFDict, context: PDFContext): void {
    for (const [dictKey, typeResources] of Object.entries(this.resources)) {
      const resources = Object.entries(typeResources);
      if (resources.length === 0) continue;
      const resourceDict = resourcesDict.update(dictKey, (prev) => prev ?? new PDFDict()) as PDFDict;
      for (const [, { resource, name }] of resources) {
        const resourceRef = context.registerResource(resource);
        resourceDict.set(name.name, resourceRef);
      }
    }
  }
}

function getResourceConfig(resource: PDFResource): { dictKey: string; prefix: string } {
  if (resource instanceof PDFFont) return { dictKey: 'Font', prefix: 'F' };
  if (resource instanceof ExtGState) return { dictKey: 'ExtGState', prefix: 'GS' };
  if (resource instanceof PDFImage) return { dictKey: 'XObject', prefix: 'Im' };
  if (resource instanceof PDFFormXObject) return { dictKey: 'XObject', prefix: 'Fm' };
  if (resource instanceof ICCColorSpace) return { dictKey: 'ColorSpace', prefix: 'CS' };
  if (resource instanceof PDFShading) return { dictKey: 'Shading', prefix: 'Sh' };
  if (resource instanceof PDFShadingPattern) return { dictKey: 'Pattern', prefix: 'P' };
  throw new Error(`Unsupported resource type: ${resource.constructor.name}`);
}
