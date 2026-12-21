import { describe, expect, it } from 'vitest';
import { isRichText, plainText } from './rich-text';

describe('plainText', () => {
  it('keeps a plain text as it is', () => {
    expect(plainText('Rooms & suites\nSix days a week')).toBe('Rooms & suites\nSix days a week');
    expect(isRichText('a < b')).toBe(false);
  });

  it('turns paragraphs and items into lines and decodes the entities', () => {
    expect(
      plainText(
        '<p>Rooms &amp; suites</p><ul><li>5 &lt; 6</li><li>&quot;sea&quot;&nbsp;view</li></ul>',
      ),
    ).toBe('Rooms & suites\n5 < 6\n"sea" view');
  });

  it('decodes each entity once: an encoded entity stays text', () => {
    expect(plainText('<p>&amp;lt;b&amp;gt; is a tag</p>')).toBe('&lt;b&gt; is a tag');
  });

  it('removes tags until none is left, so halves cannot join into a new tag', () => {
    expect(plainText('<p>a<scr<b>ipt>b</p>')).not.toMatch(/<[a-z]/i);
  });
});
