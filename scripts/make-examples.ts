/* eslint-disable no-console */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import { PDFDocument } from '../src/index.ts';

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function main() {
  await makeExample();
}

async function makeExample() {
  const start = Date.now();
  const doc = new PDFDocument();
  // A4 in pt: 595.28 x 841.89
  const page = doc.addPage(595.28, 841.89);
  page.createContents();
  const result = doc.save();
  const duration = Date.now() - start;
  const outfile = join('out', 'sample.pdf');
  await mkdir('out', { recursive: true });
  await writeFile(outfile, result);

  console.log(`created ${outfile} with ${result.byteLength} bytes (${duration} ms)`);
}
