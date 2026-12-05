import { useMemo } from 'react';
import { toHtml } from 'hast-util-to-html';
import type { Element, Nodes } from 'hast';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

/** Where the agreement's relative `(LICENSE)` link points: the license of the public repository. */
export const LICENSE_URL = 'https://github.com/JakeJamesDev/formamorph/blob/main/LICENSE';

/** The repository's copy of the contributor agreement. */
export const AGREEMENT_URL = 'https://github.com/JakeJamesDev/formamorph/blob/main/CLA.md';

const markdown = unified().use(remarkParse).use(remarkRehype);

/** Points the agreement's relative license link at the repository, and opens every link outside the page. */
function fixLinks(node: Nodes): void {
  if (node.type === 'element' && node.tagName === 'a') {
    const link = node as Element;
    if (link.properties.href === 'LICENSE') link.properties.href = LICENSE_URL;
    /* eslint-disable i18next/no-literal-string -- link attributes, not text */
    link.properties.target = '_blank';
    link.properties.rel = ['noopener', 'noreferrer'];
    /* eslint-enable i18next/no-literal-string */
  }
  if ('children' in node) node.children.forEach((child) => fixLinks(child as Nodes));
}

/** Server-authored policy markdown: the Privacy Policy and the contributor agreement. Raw HTML is dropped. */
export function CorrectionMarkdown({ text }: { text: string }) {
  const html = useMemo(() => {
    const tree = markdown.runSync(markdown.parse(text));
    fixLinks(tree);
    return toHtml(tree);
  }, [text]);

  return (
    <div
      className="min-w-0 break-words text-body text-foreground space-y-3 [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:text-title [&_h1]:font-semibold [&_h2]:text-title [&_h2]:font-semibold [&_h3]:text-label [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
