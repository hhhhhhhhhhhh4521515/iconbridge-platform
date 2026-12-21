/** True when a text holds HTML written with the editor of the back office. */
export function isRichText(text: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(text);
}

/** The words of a text without its formatting, for descriptions, search engines and previews. */
export function plainText(text: string): string {
  if (!isRichText(text)) {
    return text;
  }
  let words = text.replace(/<\/(p|li|h3|h4|blockquote)>|<br\s*\/?>/gi, '\n');
  // Until nothing is left: removing one tag must not join the halves of another.
  for (let previous = ''; previous !== words;) {
    previous = words;
    words = words.replace(/<[^>]*>/g, '');
  }
  // `&amp;` last, so "&amp;lt;" becomes the text "&lt;" and is not decoded twice.
  return words
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const PLAIN = 'leading-relaxed whitespace-pre-line text-foreground/90';

/**
 * A long text of a job. Texts written with the editor are HTML that the API has
 * reduced to a short list of formatting tags, on writing and again on reading;
 * older texts are plain and keep their line breaks.
 */
export function RichText({ text }: { text: string }) {
  return isRichText(text) ? (
    <div className="rich-text" dangerouslySetInnerHTML={{ __html: text }} />
  ) : (
    <p className={PLAIN}>{text}</p>
  );
}
