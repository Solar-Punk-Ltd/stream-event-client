// @vitest-environment jsdom
import { EVENTS, type MessageData, MessageType, MessageVia } from '@solarpunkltd/swarm-chat-js';
import { createChatMessage } from '@solarpunkltd/swarm-chat-js/message';
import { act, createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChatConfig } from '../../src/config/runtimeConfig';
import { Chat } from '../../src/features/chat/Chat/Chat';
import type { ChatReads } from '../../src/features/chat/chatParts';
import { EnsNamesProvider } from '../../src/features/chat/ens/EnsNames';
import { ChatUserProvider } from '../../src/features/chat/User';
import { ConnectProvider } from '../../src/features/connect/ConnectContext';
import { button, click, mount, type Mounted, settle } from '../helpers/dom';
import { FakeSwarmChat } from '../helpers/fakeSwarmChat';
import { BOUND_SITE, CHAT_BINDING, chatKeyFor, idOf, inThreadVerifier, messageData } from '../helpers/signedChat';
import { withThemeChoice } from '../helpers/themeChoice';
import { FORK_CHAT_WALLET_LINK, LINK_WALLET } from '../helpers/walletLinks';

vi.mock('@solarpunkltd/swarm-chat-js', async (importActual) => {
  const actual = await importActual<typeof import('@solarpunkltd/swarm-chat-js')>();
  const { FakeSwarmChat } = await import('../helpers/fakeSwarmChat');
  return { ...actual, SwarmChat: FakeSwarmChat };
});

const verifier = vi.hoisted(() => ({ current: null as ReturnType<typeof inThreadVerifier> | null }));

vi.mock('../../src/features/chat/verify/chatVerifier', () => ({
  chatVerifier: () => {
    if (!verifier.current) throw new Error('the test set no verifier');
    return verifier.current;
  },
}));

const CHAT: ChatConfig = {
  enabled: true,
  readUrl: '/chat-read',
  writeUrl: '/chat-write',
  gsocResourceId: 'd'.repeat(64),
  gsocTopic: 'gsoc-topic',
  feedOwner: '0x' + 'b'.repeat(40),
  pollIntervalMs: 750,
};

const CHAT_READS: ChatReads = {
  readFeedHead: async () => ({ kind: 'not-found', serverTimeMs: null }),
  readChunk: async () => ({ kind: 'not-found', serverTimeMs: null }),
  readBytes: async () => ({ kind: 'not-found', serverTimeMs: null }),
};

let mounted: Mounted | null = null;
let asked: string[] = [];

/** The chat panel, with an ENS endpoint and a lookup that would name the sender's wallet. */
function panel(): ReactNode {
  const resolve = async (wallet: string) => {
    asked.push(wallet);
    return wallet === LINK_WALLET ? 'ida.eth' : undefined;
  };
  return withThemeChoice(
    createElement(
      EnsNamesProvider,
      { rpcUrl: 'https://ethereum-rpc.example.org', resolve },
      createElement(
        ChatUserProvider,
        null,
        createElement(
          ConnectProvider,
          null,
          createElement(Chat, { chat: CHAT, topic: 'stream-one', reads: () => CHAT_READS }),
        ),
      ),
    ),
  );
}

async function emit(event: string, data: unknown) {
  act(() => FakeSwarmChat.latest().emitter.emit(event, data));
  await act(async () => {
    for (let turn = 0; turn < 10; turn++) {
      await Promise.resolve();
    }
  });
}

/** A message Ida sent signed in with Swarm ID, its binding for this site and her wallet link on it. */
async function idaSays(label: string): Promise<MessageData> {
  const signed = createChatMessage(await chatKeyFor(BOUND_SITE), {
    id: idOf(label),
    topic: 'chat-stream-one',
    type: MessageType.TEXT,
    text: `text of ${label}`,
    name: 'Ida',
    ts: 1_000,
    via: MessageVia.GATEWAY,
    idb: CHAT_BINDING,
    wl: FORK_CHAT_WALLET_LINK,
  }).message;
  return messageData(signed, 1, 1_000);
}

function senderLine(): Element {
  const line = document.querySelector('.chat-message .chat-message-sender');
  if (!line) throw new Error('no sender line');
  return line;
}

function detailRows(): Record<string, string> {
  const card = document.querySelector('[role="region"][aria-label="Details for this message"]');
  if (!card) throw new Error('no details card');
  return Object.fromEntries(
    [...card.querySelectorAll('dt')].map((term) => [term.textContent, term.nextElementSibling?.textContent ?? '']),
  );
}

beforeEach(() => {
  FakeSwarmChat.reset();
  verifier.current = inThreadVerifier();
  localStorage.clear();
  asked = [];
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  document.body.innerHTML = '';
});

describe('a message sent signed in with Swarm ID, with Swarm ID off in this build', () => {
  it("shows as a guest's: the name they chose, the guest badge, no account line, and no ENS name looked up", async () => {
    mounted = mount(panel());
    await settle();
    await emit(EVENTS.LOADING_INIT, false);
    await emit(EVENTS.MESSAGE_RECEIVED, await idaSays('hello'));

    expect(senderLine().querySelector('.chat-message-name')?.textContent).toBe('Ida');
    expect(senderLine().querySelector('.sender-badge-swarm-id')).toBeNull();

    click(button('Guest, show details'));
    await settle();
    const rows = detailRows();
    expect(rows.Identity).toBe('Guest');
    expect(rows).not.toHaveProperty('Swarm ID account');
    expect(rows).not.toHaveProperty('ENS');
    expect(asked).toEqual([]);
  });
});
