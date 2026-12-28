/** Elements that are never a page's words. */
export const HTML_DROPPED: readonly string[] = Object.freeze([
  'script', 'style', 'noscript', 'template', 'iframe', 'object', 'canvas', 'button', 'input', 'select', 'textarea', 'dialog',
])

/** What surrounds the main text of a page read from an address. */
export const HTML_CHROME = 'header, nav, footer, aside, [role="banner"], [role="navigation"], [role="contentinfo"], [role="complementary"]'

/** Where a page keeps its main text when it says so. */
export const HTML_MAIN = 'main, [role="main"]'

/** Fewer words than this are not an article: the page is read section by section instead. */
export const HTML_ARTICLE_MIN_WORDS = 60

/**
 * The share of the main region's words an article extract must keep: less means the page is a listing or a
 * form with facts the extractor drops.
 */
export const HTML_ARTICLE_MIN_SHARE = 0.6

/** The encoding a page declares in its head. */
export const HTML_CHARSET = /<meta[^>]{0,200}?charset\s*=\s*["']?([\w-]+)/i

/** The bytes of a page looked at for its encoding. */
export const HTML_HEAD_BYTES = 2048

/** The longest html parsed: a page is a few hundred kilobytes, and its tree weighs many times its source. */
export const HTML_MAX_BYTES = 8 * 1024 * 1024

/** A page that has scripts and fewer words than this draws itself in the browser. */
export const HTML_SCRIPTED_WORDS = 15
