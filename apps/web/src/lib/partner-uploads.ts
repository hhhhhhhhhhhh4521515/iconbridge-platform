'use client';

import {
  PARTNER_FILE_FORMATS,
  PARTNER_MAX_PAGE_FILES,
  type PartnerFile,
} from '@iconbridge/shared/partner';
import { DOCUMENT_MIME_TYPES, type DocumentFormat } from '@iconbridge/shared/candidate';
import { failure, refreshSession, sessionLost } from '@/lib/client-api';

export type PartnerFileKind = keyof typeof PARTNER_FILE_FORMATS;
export type UploadRefusal = 'empty' | 'tooLarge' | 'wrongType' | 'tooMany';
export type UploadResult = { ok: true; file: PartnerFile } | { ok: false; code: string };

/** The format a file says it is (extension, and the type when the system gives one). */
export function formatOf(file: { name: string; type: string }): DocumentFormat | null {
  const extension = file.name.split('.').pop()?.toLowerCase().replace('jpeg', 'jpg') ?? '';
  if (!(extension in DOCUMENT_MIME_TYPES)) {
    return null;
  }
  const format = extension as DocumentFormat;
  return !file.type || file.type === DOCUMENT_MIME_TYPES[format] ? format : null;
}

/**
 * The checks made before anything is sent, for one file of a kind: the API makes them again on
 * the content (format from the bytes, size from its setting).
 */
export function partnerRefusal(
  file: { name: string; type: string; size: number },
  kind: PartnerFileKind,
  maxMb: number,
): UploadRefusal | null {
  if (file.size === 0) return 'empty';
  if (file.size > maxMb * 1024 * 1024) return 'tooLarge';
  const format = formatOf(file);
  return format && PARTNER_FILE_FORMATS[kind].includes(format) ? null : 'wrongType';
}

/** Adds chosen pages to a list, refusing what is over the limit or not accepted. */
export function addPages<T extends { name: string; type: string; size: number }>(
  current: readonly T[],
  chosen: readonly T[],
  kind: PartnerFileKind,
  maxMb: number,
): { pages: T[]; refused: { name: string; reason: UploadRefusal }[] } {
  const pages = [...current];
  const refused: { name: string; reason: UploadRefusal }[] = [];
  for (const file of chosen) {
    const reason =
      pages.length >= PARTNER_MAX_PAGE_FILES ? 'tooMany' : partnerRefusal(file, kind, maxMb);
    if (reason) {
      refused.push({ name: file.name, reason });
    } else {
      pages.push(file);
    }
  }
  return { pages, refused };
}

/** Moves one page up (-1) or down (+1); out of range leaves the list as it is. */
export function movePage<T>(pages: readonly T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (index < 0 || index >= pages.length || target < 0 || target >= pages.length) {
    return [...pages];
  }
  const next = [...pages];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
}

/** Sends a form with XMLHttpRequest, the only browser API that reports upload progress. */
function send(
  url: string,
  form: FormData,
  onProgress: (percent: number) => void,
): Promise<UploadResult | 401> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    request.onerror = () => {
      resolve({ ok: false, code: 'INTERNAL_ERROR' });
    };
    request.onload = () => {
      if (request.status === 401) {
        resolve(401);
        return;
      }
      try {
        const body: unknown = JSON.parse(request.responseText);
        resolve(
          request.status >= 200 && request.status < 300
            ? { ok: true, file: body as PartnerFile }
            : { ok: false, code: failure(body).code },
        );
      } catch {
        resolve({ ok: false, code: 'INTERNAL_ERROR' });
      }
    };
    request.send(form);
  });
}

/**
 * Uploads the file of a kind, or the pages of a scan (merged by the API into one PDF), with its
 * progress. An expired access token is renewed once, like every other call.
 */
export async function uploadPartnerFile(
  target: { spaceId: string; applicationId: string; kind: PartnerFileKind },
  files: readonly File[],
  onProgress: (percent: number) => void,
): Promise<UploadResult> {
  const base = `/api/v1/partner-spaces/${target.spaceId}/applications/${target.applicationId}/files/${target.kind}`;
  const pages = files.length > 1;
  const form = () => {
    const body = new FormData();
    for (const file of files) {
      body.append(pages ? 'pages' : 'file', file, file.name);
    }
    return body;
  };
  const url = pages ? `${base}/pages` : base;
  let result = await send(url, form(), onProgress);
  if (result === 401) {
    if (!(await refreshSession())) {
      sessionLost();
      return { ok: false, code: 'UNAUTHENTICATED' };
    }
    result = await send(url, form(), onProgress);
  }
  return result === 401 ? { ok: false, code: 'UNAUTHENTICATED' } : result;
}
