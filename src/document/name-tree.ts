import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import type { PDFObject } from '../core/pdf-object.ts';
import type { PDFString } from '../core/pdf-string.ts';

/**
 * Sorts the entries of a name tree that consists only of a root node.
 * The PDF spec requires the entries to be sorted by the bytes of their
 * keys, since viewers may use a binary search.
 */
export function sortNameTree(tree: PDFDict): void {
  const elements = [...(tree.get('Names') as PDFArray)];
  const entries: { key: string; pair: PDFObject[] }[] = [];
  for (let i = 0; i < elements.length; i += 2) {
    entries.push({ key: (elements[i] as PDFString).string, pair: elements.slice(i, i + 2) });
  }
  entries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  tree.set('Names', new PDFArray(entries.flatMap((entry) => entry.pair)));
}

/**
 * Returns the first key that occurs more than once in a sorted name
 * tree, or `undefined` if all keys are unique.
 */
export function findDuplicateKey(tree: PDFDict): string | undefined {
  const names = tree.get('Names') as PDFArray;
  for (let i = 2; i < names.size(); i += 2) {
    const key = (names.at(i) as PDFString).string;
    if (key === (names.at(i - 2) as PDFString).string) return key;
  }
  return undefined;
}
