/** A place a broadcast can also be watched, or a page that goes with it, as the admin layer writes it. */
export interface StreamLink {
  label: string;
  href: string;
}

/** As many as the admin layer lets a stream carry. More than that is not something a card has room for. */
const MAX_LINKS = 4;

/**
 * The address as it reads on its own, or null when it is not https. The parsed form is what is kept:
 * `https:host/path` reads as `https://host/path` here, but a link to it written as it stands would open a
 * path on this page's own site, such as the gateway's.
 */
function httpsAddress(href: string): string | null {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * The links of an entry that are fit to show. The catalog is JSON off a feed, so `links` is read as
 * unknown: anything that is not a list is no links, and an item without a label or with an address
 * that is not https is left out, which keeps a `javascript:` address off the page.
 */
export function shownLinks(links: unknown): StreamLink[] {
  if (!Array.isArray(links)) {
    return [];
  }
  const shown: StreamLink[] = [];
  for (const link of links) {
    if (typeof link !== 'object' || link === null) continue;
    const { label, href } = link as { label?: unknown; href?: unknown };
    if (typeof label !== 'string' || typeof href !== 'string') continue;
    const address = httpsAddress(href.trim());
    if (label.trim() === '' || address === null) continue;
    shown.push({ label: label.trim(), href: address });
    if (shown.length === MAX_LINKS) break;
  }
  return shown;
}
