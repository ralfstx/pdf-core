import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import type { DocumentBuilder } from './document-builder.ts';
import type { ICCColorSpace } from './icc-color-space.ts';

/**
 * An output intent declaration for a PDF document.
 *
 * Output intents specify the intended output device or condition, and
 * are required for PDF/A and PDF/X compliance.
 */
export type OutputIntent = {
  /** The output intent subtype (e.g., 'GTS_PDFA1', 'GTS_PDFX', 'ISO_PDFE1'). */
  subtype: string;
  /** The output condition identifier (e.g., 'sRGB IEC61966-2.1'). */
  outputConditionIdentifier: string;
  /** The ICC color profile for the destination output. */
  destOutputProfile: ICCColorSpace;
  /** Human-readable output condition description. */
  outputCondition?: string;
  /** Registry name (URL) where the condition is defined. */
  registryName?: string;
  /** Additional info about the output condition. */
  info?: string;
};

/**
 * Registers an output intent in the document catalog.
 */
export function registerOutputIntent(intent: OutputIntent, docBuilder: DocumentBuilder): void {
  if (!isAscii(intent.outputConditionIdentifier)) {
    throw new Error('OutputConditionIdentifier must be an ASCII string');
  }
  if (intent.outputCondition && !isAscii(intent.outputCondition)) {
    throw new Error('OutputCondition must be an ASCII string');
  }
  if (intent.registryName && !isAscii(intent.registryName)) {
    throw new Error('RegistryName must be an ASCII string');
  }

  // ICCColorSpace registers a ref to the [/ICCBased <stream-ref>] array;
  // the stream ref at index 1 is what DestOutputProfile needs.
  const arrayRef = docBuilder.registerResource(intent.destOutputProfile);
  const array = docBuilder.context.getObject(arrayRef) as PDFArray;
  const streamRef = array.at(1) as PDFRef;

  const intentDict = PDFDict.of({
    Type: 'OutputIntent',
    S: intent.subtype,
    OutputConditionIdentifier: PDFString.of(intent.outputConditionIdentifier),
    DestOutputProfile: streamRef,
  });

  if (intent.outputCondition) {
    intentDict.set('OutputCondition', PDFString.of(intent.outputCondition));
  }
  if (intent.registryName) {
    intentDict.set('RegistryName', PDFString.of(intent.registryName));
  }
  if (intent.info) {
    intentDict.set('Info', PDFString.unicode(intent.info));
  }

  const intentRef = docBuilder.context.addObject(intentDict);
  const outputIntents = docBuilder.catalog.update('OutputIntents', (prev) => prev ?? new PDFArray()) as PDFArray;
  outputIntents.push(intentRef);
}

function isAscii(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 127) {
      return false;
    }
  }
  return true;
}
