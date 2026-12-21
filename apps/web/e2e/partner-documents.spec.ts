import { expect, test, type Locator, type Page } from '@playwright/test';
import { adminSession, PDF, PNG, pickCountry, STAMP, toast } from './support';

/**
 * The documents of a new partner application (ADR-027, amendment 4), in English, on a desk
 * and on a phone in every engine: the English level is required; the passport's pages are
 * chosen, ordered and trimmed, the CV dropped, and both upload right after the application is
 * created; the pages arrive as one PDF; the level shows as a badge and filters the list; a
 * failed upload says what happened and leaves the application. The space is "E2E …" and the
 * test deletes it.
 */

/** A real one-page PDF (the shared `PDF` has no page: the API cannot merge it). */
const PAGE_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' +
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' +
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] >>\nendobj\n' +
    'trailer\n<< /Root 1 0 R >>\n%%EOF\n',
);

/** Drops one file on an element, as a browser does when a file is dragged from the desktop. */
async function dropFile(page: Page, target: Locator, name: string, type: string, content: Buffer) {
  const transfer = await page.evaluateHandle(
    ({ base64, fileName, fileType }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], fileName, { type: fileType }));
      return data;
    },
    { base64: content.toString('base64'), fileName: name, fileType: type },
  );
  await target.dispatchEvent('drop', { dataTransfer: transfer });
}

/** The visible list of the job demand: a table on a desk, cards on a phone. */
const listOf = (page: Page) =>
  page.getByTestId('applications-table').or(page.getByTestId('applications-cards')).first();

test.describe('partner application documents', () => {
  test('passport pages and a CV upload with the new application, the English level filters', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    // The project's screen: a desk, or a phone (the admin projects are desk sized otherwise).
    const use = test.info().project.use;
    const admin = await adminSession(browser, {
      viewport: use.viewport ?? null,
      ...(use.isMobile ? { isMobile: true } : {}),
      ...(use.hasTouch ? { hasTouch: true } : {}),
      ...(use.userAgent ? { userAgent: use.userAgent } : {}),
      ...(use.deviceScaleFactor ? { deviceScaleFactor: use.deviceScaleFactor } : {}),
    });
    const project = test.info().project.name;
    const name = `E2E Documents ${STAMP}-${project}`;
    const created = await admin.request.post('/api/v1/admin/partner-spaces', {
      data: { name, country: 'PL', defaultLocale: 'en' },
    });
    expect(created.status()).toBe(201);
    const { id: spaceId } = (await created.json()) as { id: string };
    try {
      const me = (await (await admin.request.get('/api/v1/auth/me')).json()) as { id: string };
      await admin.request.post(`/api/v1/admin/partner-spaces/${spaceId}/members`, {
        data: { userId: me.id },
      });
      const job = (await (
        await admin.request.post(`/api/v1/partner-spaces/${spaceId}/jobs`, {
          data: { role: 'E2E Welder', positions: 4, locations: ['Gdańsk'] },
        })
      ).json()) as { id: string };
      const base = `/partners/en/spaces/${spaceId}`;
      const page = await admin.newPage();
      await page.goto(`${base}/applications/new?jobId=${job.id}`);
      const form = page.getByTestId('application-form');
      await expect(form.getByLabel('English level')).toBeVisible();

      // The level is required: the form says so before anything is sent.
      await expect(async () => {
        await form.getByLabel('First name', { exact: true }).fill('Samir');
        await expect(form.getByLabel('First name', { exact: true })).toHaveValue('Samir', {
          timeout: 1_000,
        });
      }).toPass({ timeout: 20_000 });
      await form.getByLabel('Last name', { exact: true }).fill('E2E Pages');
      await pickCountry(page, /Nationality/, 'Mor', 'Morocco');
      await form.getByRole('button', { name: 'Create the application' }).click();
      await expect(form.getByText('This field is required.')).toBeVisible();
      await form.getByLabel('English level').selectOption('B2');

      // Three pages chosen, a file that is not a scan refused, one page moved and one removed.
      const passport = page.getByTestId('picker-PASSPORT');
      await page.getByTestId('picker-input-PASSPORT').setInputFiles([
        { name: 'page-1.pdf', mimeType: 'application/pdf', buffer: PAGE_PDF },
        { name: 'page-2.png', mimeType: 'image/png', buffer: PNG },
        { name: 'page-3.png', mimeType: 'image/png', buffer: PNG },
        { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') },
      ]);
      await expect(passport.getByRole('alert')).toContainText(
        'notes.txt: not an accepted format (PDF, JPG or PNG).',
      );
      const pages = passport.getByTestId('picked-file');
      await expect(pages).toHaveCount(3);
      await passport.getByRole('button', { name: 'Move up: page-3.png' }).click();
      await expect(pages.nth(1)).toContainText('page-3.png');
      await expect(pages.nth(1)).toContainText('Page 2');
      await passport.getByRole('button', { name: 'Remove: page-2.png' }).click();
      await expect(pages).toHaveCount(2);
      await expect(pages).toHaveText([/Page 1\s*page-1\.pdf/, /Page 2\s*page-3\.png/]);

      // The CV is dropped on its box.
      const cv = page.getByTestId('picker-CV');
      await dropFile(
        page,
        page.getByTestId('picker-drop-CV'),
        'cv-samir.pdf',
        'application/pdf',
        PDF,
      );
      await expect(cv.getByTestId('picked-file')).toContainText('cv-samir.pdf');

      await form.getByRole('button', { name: 'Create the application' }).click();
      await expect(toast(page, 'Application created with its documents.')).toBeVisible({
        timeout: 20_000,
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Samir E2E Pages' })).toBeVisible();
      await expect(page.getByTestId('file-title-PASSPORT')).toHaveText('Passport (2 pages)');
      await expect(page.getByTestId('file-PASSPORT')).toContainText('passport.pdf');
      await expect(page.getByTestId('file-PASSPORT')).toContainText(
        'The pages were merged into one PDF',
      );
      await expect(page.getByTestId('file-CV')).toContainText('cv-samir.pdf');
      await expect(page.getByTestId('application-form').getByLabel('English level')).toHaveValue(
        'B2',
      );

      // More pages on the application page: chosen together, ordered, then sent.
      await page.getByTestId('file-input-PASSPORT').setInputFiles([
        { name: 'scan-a.png', mimeType: 'image/png', buffer: PNG },
        { name: 'scan-b.png', mimeType: 'image/png', buffer: PNG },
        { name: 'scan-c.pdf', mimeType: 'application/pdf', buffer: PAGE_PDF },
      ]);
      const pending = page.getByTestId('pending-PASSPORT');
      await expect(pending.getByTestId('picked-file')).toHaveCount(3);
      await pending.getByRole('button', { name: 'Upload 3 pages' }).click();
      await expect(toast(page, 'File uploaded.')).toBeVisible();
      await expect(page.getByTestId('file-title-PASSPORT')).toHaveText('Passport (3 pages)');

      // The level is in the history when it changes.
      await page.getByTestId('application-form').getByLabel('English level').selectOption('C1');
      await page.getByTestId('save-bar').getByRole('button', { name: 'Save' }).click();
      await expect(toast(page, 'Application saved.')).toBeVisible();
      await page.reload();
      await expect(page.getByTestId('history')).toContainText(
        'English level: B2 – Upper intermediate → C1 – Advanced',
      );

      // The badge in the job demand's list, and the filter.
      await page.goto(`${base}/jobs/${job.id}`);
      await expect(listOf(page).getByTestId('english-badge')).toHaveText('English C1');
      await page.getByTestId('english-filter').selectOption('A1');
      await expect(page.getByTestId('no-application')).toBeVisible();
      await page.getByTestId('english-filter').selectOption('C1');
      await expect(listOf(page)).toContainText('Samir E2E Pages');

      // A failed upload: the application exists, the error says why, the way on is offered.
      await page.goto(`${base}/applications/new?jobId=${job.id}`);
      const second = page.getByTestId('application-form');
      await expect(async () => {
        await second.getByLabel('First name', { exact: true }).fill('Nora');
        await expect(second.getByLabel('First name', { exact: true })).toHaveValue('Nora', {
          timeout: 1_000,
        });
      }).toPass({ timeout: 20_000 });
      await second.getByLabel('Last name', { exact: true }).fill('E2E Broken');
      await pickCountry(page, /Nationality/, 'Mor', 'Morocco');
      await second.getByLabel('English level').selectOption('NONE');
      // A PDF without pages cannot be merged: the API refuses it after the application exists.
      await page.getByTestId('picker-input-PASSPORT').setInputFiles([
        { name: 'damaged.pdf', mimeType: 'application/pdf', buffer: PDF },
        { name: 'page.png', mimeType: 'image/png', buffer: PNG },
      ]);
      await second.getByRole('button', { name: 'Create the application' }).click();
      const result = page.getByTestId('documents-upload');
      await expect(result.getByRole('alert')).toContainText(
        'The application was created, but this file was not uploaded: Passport. A PDF cannot be read',
      );
      await expect(result.getByRole('button', { name: 'Try again' })).toBeVisible();
      await result.getByRole('link', { name: 'Open the application' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Nora E2E Broken' })).toBeVisible();
      await expect(page.getByTestId('file-title-PASSPORT')).toHaveText('Passport');
    } finally {
      await admin.request.delete(`/api/v1/admin/partner-spaces/${spaceId}`, {
        data: { confirmName: name },
      });
      await admin.close();
    }
  });
});
