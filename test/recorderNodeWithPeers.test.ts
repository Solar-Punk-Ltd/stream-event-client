import assert from 'node:assert/strict';
import { describe, it } from 'vitest';

import { answerOfANodeWithPeers } from '../e2e/record/nodeWithPeers';

const ADDRESS = 'ab'.repeat(32);
const OWNER = 'cd'.repeat(20);
const TOPIC = 'ef'.repeat(32);
const CHUNK_READ = `/bee/chunks/${ADDRESS}`;
/** Bee's answer to a chunk read with no usable peer to ask, as Bee 2.8.4 and later write it. */
const NO_USABLE_PEER = '{"code":503,"message":"chunk could not be retrieved because no usable peer was available"}\n\n';

describe("the recorder's stand-in for a gateway with peers", () => {
  it('answers a chunk read the node had no usable peer for with the 404 of a node whose peers lack the chunk', () => {
    const answer = answerOfANodeWithPeers(CHUNK_READ, 503, NO_USABLE_PEER);
    assert.equal(answer?.status, 404);
    assert.equal(answer?.contentType, 'application/json; charset=utf-8');
    assert.equal(answer?.body, '{"code":404,"message":"chunk not found"}\n\n');
  });

  it('keeps every other answer the node gives to a chunk read', () => {
    assert.equal(answerOfANodeWithPeers(CHUNK_READ, 200, 'the chunk'), null);
    assert.equal(answerOfANodeWithPeers(CHUNK_READ, 404, '{"code":404,"message":"chunk not found"}\n\n'), null);
    assert.equal(answerOfANodeWithPeers(CHUNK_READ, 500, '{"code":500,"message":"read chunk failed"}\n\n'), null);
    assert.equal(answerOfANodeWithPeers(CHUNK_READ, 503, '{"code":503,"message":"Service Unavailable"}\n\n'), null);
    assert.equal(answerOfANodeWithPeers(CHUNK_READ, 503, 'Service Unavailable'), null);
  });

  it('keeps the answer to every read but a chunk read', () => {
    const feedUpdate =
      '{"code":503,"message":"feed update could not be retrieved because no usable peer was available"}\n\n';
    assert.equal(answerOfANodeWithPeers(`/bee/feeds/${OWNER}/${TOPIC}`, 503, feedUpdate), null);
    assert.equal(answerOfANodeWithPeers(`/bee/soc/${OWNER}/${TOPIC}`, 503, NO_USABLE_PEER), null);
    assert.equal(answerOfANodeWithPeers(`/bee/bytes/${ADDRESS}`, 503, NO_USABLE_PEER), null);
  });
});
