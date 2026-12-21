import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshSession, sessionLost } from '@/lib/client-api';
import { addPages, formatOf, movePage, partnerRefusal, uploadPartnerFile } from './partner-uploads';

vi.mock('@/lib/client-api', () => ({
  failure: (body: unknown) =>
    typeof body === 'object' && body !== null && 'code' in body
      ? { code: String(body.code) }
      : { code: 'INTERNAL_ERROR' },
  refreshSession: vi.fn(),
  sessionLost: vi.fn(),
}));

const file = (name: string, type: string, size = 1000) => ({ name, type, size });

describe('partner uploads', () => {
  it('reads the format from the extension, and the type when there is one', () => {
    expect(formatOf(file('Scan.JPEG', 'image/jpeg'))).toBe('jpg');
    expect(formatOf(file('page.png', ''))).toBe('png');
    expect(formatOf(file('page.png', 'image/jpeg'))).toBeNull();
    expect(formatOf(file('notes.txt', 'text/plain'))).toBeNull();
  });

  it('refuses what the kind does not accept, an empty file and one over the limit', () => {
    expect(partnerRefusal(file('p.pdf', 'application/pdf'), 'PASSPORT', 5)).toBeNull();
    expect(partnerRefusal(file('cv.jpg', 'image/jpeg'), 'CV', 5)).toBe('wrongType');
    expect(
      partnerRefusal(
        file('cv.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
        'CV',
        5,
      ),
    ).toBeNull();
    expect(partnerRefusal(file('p.pdf', 'application/pdf', 0), 'PASSPORT', 5)).toBe('empty');
    expect(
      partnerRefusal(file('p.pdf', 'application/pdf', 5 * 1024 * 1024 + 1), 'PASSPORT', 5),
    ).toBe('tooLarge');
  });

  it('adds pages up to 10, in order, and says why the others were left out', () => {
    const nine = Array.from({ length: 9 }, (_, index) =>
      file(`p${String(index)}.png`, 'image/png'),
    );
    const { pages, refused } = addPages(
      nine,
      [file('a.docx', ''), file('ten.jpg', 'image/jpeg'), file('eleven.pdf', 'application/pdf')],
      'PASSPORT',
      5,
    );
    expect(pages.map((page) => page.name).slice(-1)).toEqual(['ten.jpg']);
    expect(pages).toHaveLength(10);
    expect(refused).toEqual([
      { name: 'a.docx', reason: 'wrongType' },
      { name: 'eleven.pdf', reason: 'tooMany' },
    ]);
  });

  it('moves a page up or down, and leaves the ends as they are', () => {
    expect(movePage(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(movePage(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(movePage(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(movePage(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
});

/** A stand-in for XMLHttpRequest that answers each request from a queue. */
type Answer = { status: number; body?: string } | 'network-error';
const answers: Answer[] = [];
const sent: { method: string; url: string; fields: string[] }[] = [];

class FakeRequest {
  status = 0;
  responseText = '';
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private method = '';
  private url = '';
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  send(form: FormData) {
    sent.push({ method: this.method, url: this.url, fields: [...form.keys()] });
    const answer = answers.shift() ?? { status: 500, body: '{}' };
    queueMicrotask(() => {
      this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 } as ProgressEvent);
      this.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 } as ProgressEvent);
      if (answer === 'network-error') {
        this.onerror?.();
        return;
      }
      this.status = answer.status;
      this.responseText = answer.body ?? '';
      this.onload?.();
    });
  }
}

describe('uploading the files of a partner application', () => {
  const target = { spaceId: 's1', applicationId: 'a1', kind: 'PASSPORT' as const };
  const page = (name: string) => new File(['%PDF'], name, { type: 'application/pdf' });
  const stored = JSON.stringify({ id: 'f1', kind: 'PASSPORT', pageCount: 2 });

  beforeEach(() => {
    answers.length = 0;
    sent.length = 0;
    vi.stubGlobal('XMLHttpRequest', FakeRequest);
    vi.mocked(refreshSession).mockReset();
    vi.mocked(sessionLost).mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends one file to the route of its kind, with its progress', async () => {
    answers.push({ status: 200, body: stored });
    const progress: number[] = [];
    const result = await uploadPartnerFile(target, [page('p.pdf')], (percent) => {
      progress.push(percent);
    });
    expect(result).toEqual({ ok: true, file: JSON.parse(stored) as unknown });
    expect(sent).toEqual([
      {
        method: 'PUT',
        url: '/api/v1/partner-spaces/s1/applications/a1/files/PASSPORT',
        fields: ['file'],
      },
    ]);
    expect(progress).toEqual([50]);
  });

  it('sends several pages together to the pages route, in their order', async () => {
    answers.push({ status: 200, body: stored });
    await uploadPartnerFile(target, [page('1.pdf'), page('2.pdf')], () => undefined);
    expect(sent[0]?.url).toBe('/api/v1/partner-spaces/s1/applications/a1/files/PASSPORT/pages');
    expect(sent[0]?.fields).toEqual(['pages', 'pages']);
  });

  it("returns the API's error code, and INTERNAL_ERROR when there is no answer to read", async () => {
    answers.push({ status: 422, body: JSON.stringify({ code: 'UNREADABLE_FILE' }) });
    answers.push({ status: 502, body: '<html>' });
    answers.push('network-error');
    expect(await uploadPartnerFile(target, [page('p.pdf')], () => undefined)).toEqual({
      ok: false,
      code: 'UNREADABLE_FILE',
    });
    expect(await uploadPartnerFile(target, [page('p.pdf')], () => undefined)).toEqual({
      ok: false,
      code: 'INTERNAL_ERROR',
    });
    expect(await uploadPartnerFile(target, [page('p.pdf')], () => undefined)).toEqual({
      ok: false,
      code: 'INTERNAL_ERROR',
    });
  });

  it('renews an expired session once and sends again', async () => {
    vi.mocked(refreshSession).mockResolvedValue(true);
    answers.push({ status: 401 }, { status: 200, body: stored });
    const result = await uploadPartnerFile(target, [page('p.pdf')], () => undefined);
    expect(result.ok).toBe(true);
    expect(sent).toHaveLength(2);
    expect(sessionLost).not.toHaveBeenCalled();
  });

  it('gives up when the session cannot be renewed, or is refused again', async () => {
    vi.mocked(refreshSession).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    answers.push({ status: 401 });
    expect(await uploadPartnerFile(target, [page('p.pdf')], () => undefined)).toEqual({
      ok: false,
      code: 'UNAUTHENTICATED',
    });
    expect(sessionLost).toHaveBeenCalledOnce();
    answers.push({ status: 401 }, { status: 401 });
    expect(await uploadPartnerFile(target, [page('p.pdf')], () => undefined)).toEqual({
      ok: false,
      code: 'UNAUTHENTICATED',
    });
  });
});
