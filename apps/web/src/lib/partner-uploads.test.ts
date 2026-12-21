import { describe, expect, it } from 'vitest';
import { addPages, formatOf, movePage, partnerRefusal } from './partner-uploads';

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
