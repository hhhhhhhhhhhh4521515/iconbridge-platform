import { HttpStatus } from '@nestjs/common';
import { PARTNER_MAX_PAGES } from '@iconbridge/shared';
import { lazy } from '../common/lazy.js';
import { AppException } from '../common/errors/app.exception.js';
import type { InspectedFile } from '../documents/file-inspection.js';

/** Loaded with the first scan, not when the API starts (ADR-017). */
const pdfLib = lazy(() => import('pdf-lib'));

/** A4 portrait in PDF points; an image wider than tall gets a landscape page. */
const A4 = { short: 595.28, long: 841.89 };
const MARGIN = 24;

export const unreadablePdf = () =>
  new AppException(
    'UNREADABLE_FILE',
    HttpStatus.UNPROCESSABLE_ENTITY,
    'A PDF cannot be read: it is damaged or protected by a password',
  );

export const tooManyPages = (details: Record<string, number>) =>
  new AppException(
    'TOO_MANY_PAGES',
    HttpStatus.UNPROCESSABLE_ENTITY,
    'The scan has more files or pages than allowed',
    details,
  );

/** Pages of a PDF, or null when it cannot be read (an upload of one file is kept as it is). */
export async function countPdfPages(content: Buffer): Promise<number | null> {
  try {
    const { PDFDocument } = await pdfLib();
    const document = await PDFDocument.load(content, { updateMetadata: false });
    const pages = document.getPageCount();
    return pages >= 1 && pages <= PARTNER_MAX_PAGES ? pages : null;
  } catch {
    return null;
  }
}

/**
 * Merges the files of a scan, in the order given, into one PDF (ADR-027, amendment 4): the
 * pages of each PDF are copied, and each image (already decoded and encoded again without
 * its metadata by inspectUpload) becomes one A4 page, fitted inside a small margin. The
 * merged document carries no title, author or subject: nothing personal in its metadata.
 */
export async function mergeScan(
  parts: readonly InspectedFile[],
): Promise<{ content: Buffer; pageCount: number }> {
  const { PDFDocument } = await pdfLib();
  const merged = await PDFDocument.create({ updateMetadata: false });
  for (const part of parts) {
    if (part.format === 'pdf') {
      // A damaged PDF can fail while loading, counting or copying: each is "cannot be read".
      let source;
      let count;
      try {
        source = await PDFDocument.load(part.content, { updateMetadata: false });
        count = source.getPageCount();
      } catch {
        throw unreadablePdf();
      }
      if (count === 0) {
        throw unreadablePdf();
      }
      if (merged.getPageCount() + count > PARTNER_MAX_PAGES) {
        throw tooManyPages({ maxPages: PARTNER_MAX_PAGES });
      }
      let pages;
      try {
        pages = await merged.copyPages(source, source.getPageIndices());
      } catch {
        throw unreadablePdf();
      }
      for (const page of pages) {
        merged.addPage(page);
      }
      continue;
    }
    if (merged.getPageCount() + 1 > PARTNER_MAX_PAGES) {
      throw tooManyPages({ maxPages: PARTNER_MAX_PAGES });
    }
    const image =
      part.format === 'jpg'
        ? await merged.embedJpg(part.content)
        : await merged.embedPng(part.content);
    const landscape = image.width > image.height;
    const width = landscape ? A4.long : A4.short;
    const height = landscape ? A4.short : A4.long;
    const scale = Math.min(
      (width - 2 * MARGIN) / image.width,
      (height - 2 * MARGIN) / image.height,
      // A small image is not blown up beyond 2 points per pixel.
      2,
    );
    const drawn = { width: image.width * scale, height: image.height * scale };
    const page = merged.addPage([width, height]);
    page.drawImage(image, {
      x: (width - drawn.width) / 2,
      y: (height - drawn.height) / 2,
      ...drawn,
    });
  }
  const bytes = await merged.save({ useObjectStreams: true });
  return { content: Buffer.from(bytes), pageCount: merged.getPageCount() };
}
