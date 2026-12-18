import type { Page } from '@playwright/test';

/**
 * The recorder's node is the only Bee node on its chain, so it has nobody to ask for a chunk it does not hold. Bee 2.8.4
 * and later answer such a read 503, saying no usable peer was available, where a node with peers asks them and answers
 * 404 once none of them holds the chunk. The page reads through gateways that have peers, and it counts a 503 as the
 * gateway failing, so the recorder hands it the 404 a gateway gives, and that 404 is what the recording holds.
 *
 * Only a chunk read is answered so. Bee answers a feed lookup and a single-owner chunk read 404 with no peer to ask as
 * well, and every other read the page makes is of something the recorder published.
 */

/** `GET {gateway}/chunks/{address}`. */
const CHUNK_READ = /\/chunks\/[0-9a-f]{64}$/;

/** The status and message of Bee's answer to a chunk read with no usable peer to ask, from its `pkg/api/chunk.go`. */
const NO_USABLE_PEER = {
  status: 503,
  message: 'chunk could not be retrieved because no usable peer was available',
};

/** Bee's answer to a chunk read its peers do not hold, byte for byte as its `jsonhttp` package writes it. */
const CHUNK_NOT_FOUND = {
  status: 404,
  contentType: 'application/json; charset=utf-8',
  body: '{"code":404,"message":"chunk not found"}\n\n',
} as const;

/**
 * The answer a node with peers gives in place of the recorder's node's own, or null when the node's own answer stands,
 * as it does for anything but a chunk read the node answered for having no usable peer.
 */
export function answerOfANodeWithPeers(pathname: string, status: number, body: string): typeof CHUNK_NOT_FOUND | null {
  if (!CHUNK_READ.test(pathname) || status !== NO_USABLE_PEER.status) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(body);
    const message = typeof parsed === 'object' && parsed !== null ? (parsed as { message?: unknown }).message : null;
    return message === NO_USABLE_PEER.message ? CHUNK_NOT_FOUND : null;
  } catch {
    return null;
  }
}

/** Has the node answer every chunk read the page makes, with the answer of a node with peers where one stands in. */
export async function answerChunkReadsAsANodeWithPeers(page: Page): Promise<void> {
  await page.route(
    (url) => CHUNK_READ.test(url.pathname),
    async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      const response = await route.fetch();
      const standIn =
        response.status() === NO_USABLE_PEER.status
          ? answerOfANodeWithPeers(new URL(route.request().url()).pathname, response.status(), await response.text())
          : null;
      await route.fulfill(standIn ?? { response });
    },
  );
}
