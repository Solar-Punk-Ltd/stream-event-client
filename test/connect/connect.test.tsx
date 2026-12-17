// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { nicknameLogin } from '../../src/features/chat/auth/login';
import { persistUserSession } from '../../src/features/chat/auth/persistence';
import {
  button,
  click,
  dialog,
  doubleClick,
  type Mounted,
  press,
  queryButton,
  settle,
  text,
  type,
  waitFor,
} from '../helpers/dom';
import { WEEB3_PARTS_NOTE } from '../../src/features/connect/connectWords';
import { chatConfig, connectPage, seen } from '../helpers/connectPage';
import { fakeSwarmId } from '../helpers/fakeSwarmId';
import { defaultRouting } from '../../src/swarm/routing';
import { minimalConfig } from '../helpers/themeChoice';

const CATALOG_OWNER = '1'.repeat(40);
const STREAM_OWNER = 'e'.repeat(40);
const SEGMENT = 'ab'.repeat(32);
const LIST = JSON.stringify([
  { owner: STREAM_OWNER, topic: 'main-stage', title: 'Main stage', timestamp: 1, mediatype: 'video', state: 'vod' },
]);
const PLAYLIST = `#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2.0,\n${SEGMENT}\n#EXT-X-ENDLIST\n`;
const GATEWAY = 'https://gw.example.org';

const realFetch = globalThis.fetch;
/** Hosts that answer but do not let this page read the answer, as a node without this site in its CORS list. */
let refusingHosts: string[];
let mounted: Mounted | null = null;

/** A Bee node serving this event, and a refusal for every request to a host in {@link refusingHosts}. */
function answering(input: RequestInfo | URL, init?: RequestInit): Response {
  const url = new URL(String(input), 'http://localhost');
  if (refusingHosts.includes(url.origin)) {
    if (init?.mode === 'no-cors') {
      return new Response(null);
    }
    throw new TypeError('Failed to fetch');
  }
  const path = url.pathname;
  if (path.endsWith('/health')) {
    return Response.json({ status: 'ok', version: '2.8.2', apiVersion: '7.3.0' });
  }
  if (path.endsWith('/readiness')) {
    return Response.json({ status: 'ready' });
  }
  if (path.endsWith('/peers')) {
    return Response.json({ peers: [{ address: 'cd'.repeat(32) }] });
  }
  if (path.includes('/feeds/') && path.includes(CATALOG_OWNER)) {
    return new Response(LIST, { headers: { 'swarm-feed-index': '0000000000000000' } });
  }
  if (path.includes('/feeds/')) {
    return new Response(PLAYLIST);
  }
  return new Response(new Uint8Array([1, 2, 3]));
}

async function openConnect(config = chatConfig()) {
  mounted = connectPage({ config });
  await settle();
  click(button(/^(My Swarm|Ada)/));
  await settle();
}

const section = (name: string) => dialog()?.querySelector(`section[aria-label="${name}"]`) ?? null;

beforeEach(() => {
  localStorage.clear();
  refusingHosts = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => answering(input, init)) as typeof fetch;
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  globalThis.fetch = realFetch;
  document.body.innerHTML = '';
});

describe("the header's My Swarm button", () => {
  it('says My Swarm while the viewer is not chatting, and on a site with no chat', async () => {
    mounted = connectPage({ config: minimalConfig() });
    await settle();

    expect(button('My Swarm').getAttribute('aria-haspopup')).toBe('dialog');
  });

  it("shows the guest's name with its badge once chatting", async () => {
    persistUserSession(nicknameLogin('Ada'));
    mounted = connectPage();
    await settle();

    expect(button(/^Ada/).querySelector('svg')?.getAttribute('class')).toBe('sender-badge-guest');
  });
});

describe('My Swarm', () => {
  it('holds the ID, Swarm access and Use for, in that order, and no chat stamp yet', async () => {
    await openConnect();

    expect([...(dialog()?.querySelectorAll('section') ?? [])].map((part) => part.getAttribute('aria-label'))).toEqual([
      'ID',
      'Swarm access',
      'Use for',
    ]);
    expect(dialog()?.querySelector('h2')?.textContent).toBe('My Swarm');
  });

  it("names a chatting viewer once, in its ID, under the panel's own title", async () => {
    persistUserSession(nicknameLogin('Ada'));
    await openConnect();

    expect(dialog()?.querySelector('h2')?.textContent).toBe('My Swarm');
    expect(dialog()?.textContent?.split('Ada')).toHaveLength(2);
  });

  it('asks a guest for a name with advice under it, then a beta note for the sources', async () => {
    await openConnect();
    const id = section('ID')!;

    expect(id.textContent).toContain('For the smoothest experience, go with the defaults and a simple name.');
    expect(id.querySelector('.connect-beta')?.textContent).toContain('Beta: your own way into Swarm');
    expect(button('Chat as guest').classList.contains('connect-small')).toBe(false);
  });

  it('names Swarm ID in the beta note where the page offers it', async () => {
    mounted = connectPage({ swarmId: await fakeSwarmId() });
    await settle();
    click(button('My Swarm'));
    await settle();

    expect(section('ID')?.querySelector('.connect-beta')?.textContent).toContain(
      'Beta: Swarm ID and your own way into Swarm',
    );
  });

  it('has no ID on a site with no chat', async () => {
    await openConnect(minimalConfig());

    expect(section('ID')).toBeNull();
    expect(section('Swarm access')).not.toBeNull();
  });

  it('lists every source in one list, the offered ones badged, with kind and address, and its settings', async () => {
    await openConnect();
    const rows = [...(section('Swarm access')?.querySelectorAll('[data-source-row]') ?? [])];

    expect(rows.map((row) => row.querySelector('.connect-row-name')?.textContent)).toEqual([
      'Event gateway',
      'Backup gateway',
    ]);
    expect(rows[0].textContent).toContain('Offered');
    expect(rows[0].textContent).toContain('Gateway · https://event.example.com');
    expect(button('Settings of Event gateway')).toBeTruthy();
  });

  it('closes on its close button and goes back to its menu the next time', async () => {
    await openConnect();
    click(button('Add source'));
    click(button('Close My Swarm'));
    expect(dialog()).toBeNull();

    click(button('My Swarm'));
    expect(dialog()?.querySelector('h2')?.textContent).toBe('My Swarm');
  });
});

describe("My Swarm's views", () => {
  it('go back one view on Escape, and only Escape on the menu closes My Swarm', async () => {
    await openConnect();
    click(button('Add source'));
    click(button(/^Gateway/));
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Add a gateway');

    press(document.body, 'Escape');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Add source');
    press(document.body, 'Escape');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('My Swarm');
    press(document.body, 'Escape');
    expect(dialog()).toBeNull();
  });

  it('take focus to the new view, its first field where it has one and its title otherwise', async () => {
    await openConnect();
    click(button('Add source'));
    await settle();
    expect(document.activeElement?.textContent).toBe('Add source');

    click(button(/^Gateway/));
    await settle();
    expect(document.activeElement).toBe(dialog()?.querySelector('input'));

    click(button('Back'));
    await settle();
    expect(document.activeElement?.textContent).toBe('Add source');
  });
});

describe('adding a source', () => {
  it('offers a gateway, a Bee node of your own and Weeb3, each with its line', async () => {
    await openConnect();
    click(button('Add source'));

    expect(text()).toContain('A Swarm gateway at an https address');
    expect(text()).toContain('On this computer or at an https address');
    expect(text()).toContain('A Swarm node in this browser tab');
  });

  it('keeps Add disabled until every check passed, and adds nothing before', async () => {
    await openConnect();
    click(button('Add source'));
    click(button(/^Gateway/));

    expect(button('Add gateway').disabled).toBe(true);
    type(addressField(), GATEWAY);
    click(button('Test connection'));
    await waitFor(() => (button('Add gateway').disabled ? null : true));

    expect([...document.querySelectorAll('[data-check]')].map((line) => line.getAttribute('data-state'))).toEqual([
      'passed',
      'passed',
      'passed',
      'passed',
      'passed',
      'passed',
    ]);
    expect(seen.app!.sources).toHaveLength(2);
  });

  it('adds a gateway once, however fast Add is clicked twice', async () => {
    await openConnect();
    click(button('Add source'));
    click(button(/^Gateway/));
    type(addressField(), GATEWAY);
    click(button('Test connection'));
    await waitFor(() => (button('Add gateway').disabled ? null : true));
    doubleClick(button('Add gateway'));
    await settle();

    expect(seen.app!.sources.filter(({ url }) => url === GATEWAY)).toHaveLength(1);
  });

  it("adds a gateway that passed, back on My Swarm's menu, without putting it in use", async () => {
    await openConnect();
    click(button('Add source'));
    click(button(/^Gateway/));
    type(addressField(), GATEWAY);
    click(button('Test connection'));
    await waitFor(() => (button('Add gateway').disabled ? null : true));
    click(button('Add gateway'));
    await settle();

    expect(seen.app!.sources.at(-1)).toMatchObject({
      type: 'gateway',
      name: 'My gateway',
      url: GATEWAY,
      offered: false,
    });
    expect(seen.app!.parts.player).toBe('event');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('My Swarm');
  });

  it('stops at the first check that fails, says what to fix, and adds nothing', async () => {
    refusingHosts = [GATEWAY];
    await openConnect();
    click(button('Add source'));
    click(button(/^Gateway/));
    type(addressField(), GATEWAY);
    click(button('Test connection'));
    await waitFor(() => document.querySelector('.connect-warn'));

    expect([...document.querySelectorAll('[data-check]')].map((line) => line.getAttribute('data-state'))).toEqual([
      'passed',
      'failed',
      'skipped',
      'skipped',
      'skipped',
      'skipped',
    ]);
    expect(document.querySelector('.connect-warn')?.textContent).toContain(
      "Not added. It does not allow this site (CORS).Its operator has to add this site to Bee's cors-allowed-origins.",
    );
    expect(button('Add gateway').disabled).toBe(true);
  });

  it('asks for the checks again once the address changes after they passed', async () => {
    await openConnect();
    click(button('Add source'));
    click(button(/^Gateway/));
    type(addressField(), GATEWAY);
    click(button('Test connection'));
    await waitFor(() => (button('Add gateway').disabled ? null : true));

    type(addressField(), 'https://other.example.org');
    expect(button('Add gateway').disabled).toBe(true);
  });

  it('offers one Bee node of your own, its tile saying so once added', async () => {
    await openConnect();
    click(button('Add source'));
    click(button(/^My Bee node/));
    expect(addressField().value).toBe('http://localhost:1633');
    click(button('Test connection'));
    await waitFor(() => (button('Add node').disabled ? null : true));
    click(button('Add node'));
    await settle();
    click(button('Add source'));

    expect(button(/^My Bee node/).disabled).toBe(true);
    expect(button(/^My Bee node/).textContent).toContain('Already added');
  });
});

function addressField(): HTMLInputElement {
  const label = [...document.querySelectorAll('label')].find((candidate) => candidate.textContent === 'Address');
  return document.getElementById(label?.htmlFor ?? '') as HTMLInputElement;
}

describe("a source's settings", () => {
  it('are read only for a source the event offers, which cannot be removed', async () => {
    await openConnect();
    click(button('Settings of Event gateway'));

    expect(text()).toContain('Offered by this event. It cannot be changed or removed.');
    expect([...(dialog()?.querySelectorAll('input') ?? [])].every((field) => field.disabled)).toBe(true);
    expect(queryButton('Remove')).toBeNull();
  });

  it('run the same checks again on asking', async () => {
    await openConnect();
    click(button('Settings of Backup gateway'));
    click(button('Test connection'));
    await waitFor(() =>
      [...document.querySelectorAll('[data-check]')].every((line) => line.getAttribute('data-state') === 'passed')
        ? true
        : null,
    );

    expect(document.querySelectorAll('[data-check]')).toHaveLength(6);
  });

  it('remove an added source, moving every part that read from it to the event gateway', async () => {
    await openConnect();
    const id = seen.app!.addSource({ type: 'gateway', name: 'Mine', url: GATEWAY });
    await settle();
    seen.app!.setRouting({
      mode: 'per-part',
      source: 'event',
      parts: { player: id, 'stream-list': 'backup', previews: id, chat: id },
    });
    await settle();
    click(button('Settings of Mine'));
    click(button('Remove'));
    await settle();

    expect(seen.app!.parts).toEqual({ player: 'event', 'stream-list': 'backup', previews: 'event', chat: 'event' });
    expect(seen.app!.sources.map(({ id: kept }) => kept)).not.toContain(id);
  });
});

describe('use for', () => {
  it('reads every part from the source picked for all features, the chat history included', async () => {
    await openConnect();
    const select = section('Use for')!.querySelector('select')!;
    expect([...select.options].map((option) => option.textContent)).toEqual(['Event gateway', 'Backup gateway']);

    select.value = 'backup';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();

    expect(seen.app!.parts).toEqual({ player: 'backup', 'stream-list': 'backup', previews: 'backup', chat: 'backup' });
  });

  it('per feature, picks the video, the stream list, the previews and the chat history apart', async () => {
    await openConnect();
    click(button('Per feature'));
    await settle();

    const labels = [...section('Use for')!.querySelectorAll('label')].map((label) => label.textContent);
    expect(labels).toEqual(['Video', 'Stream list', 'Previews', 'Chat history']);
    expect(text()).not.toContain('Event chat service');
    expect(text()).not.toContain('Same as video');
  });

  it('shows the default gateway for all features saved on the node in this browser', async () => {
    await openConnect();
    const id = seen.app!.addSource({ type: 'weeb-3', name: '', url: '' });
    seen.app!.setRouting({ ...seen.app!.routing, source: id });
    await settle();
    const [all] = [...section('Use for')!.querySelectorAll('select')];

    expect(all.selectedOptions[0]?.textContent).toBe('Event gateway');
  });

  it('offers the node in this browser for the video alone, and says what it is used for', async () => {
    await openConnect();
    seen.app!.addSource({ type: 'weeb-3', name: '', url: '' });
    await settle();
    const weeb3In = (select: HTMLSelectElement) =>
      [...select.options].some(({ textContent }) => textContent === 'Weeb3');
    const [all] = [...section('Use for')!.querySelectorAll('select')];
    expect(weeb3In(all)).toBe(false);
    expect(section('Use for')!.textContent).toContain(WEEB3_PARTS_NOTE);
    click(button('Per feature'));
    await settle();

    const offered = [...section('Use for')!.querySelectorAll('label')].map((label) => [
      label.textContent,
      weeb3In(section('Use for')!.querySelector<HTMLSelectElement>(`#${CSS.escape(label.htmlFor)}`)!),
    ]);
    expect(offered).toEqual([
      ['Video', true],
      ['Stream list', false],
      ['Previews', false],
      ['Chat history', false],
    ]);
  });
});

describe('with the experimental parts turned off', () => {
  const SAVED_SOURCES = JSON.stringify([
    { id: 'added-1', type: 'bee-node', name: 'Desk node', url: 'http://localhost:1633' },
  ]);
  const SAVED_ROUTING = JSON.stringify({ mode: 'all', source: 'added-1', parts: {} });
  const off = (extra: Record<string, unknown> = {}) => chatConfig({ experimental: false, ...extra });

  it('holds only the ID, a guest name and its hint, with no beta note and no Swarm ID', async () => {
    const swarmId = await fakeSwarmId();
    mounted = connectPage({ config: off({ swarmId: { url: 'https://id.example.com' } }), swarmId });
    await settle();
    click(button('My Swarm'));
    await settle();

    expect([...(dialog()?.querySelectorAll('section') ?? [])].map((part) => part.getAttribute('aria-label'))).toEqual([
      'ID',
    ]);
    expect(section('ID')?.textContent).toContain(
      'For the smoothest experience, go with the defaults and a simple name.',
    );
    expect(section('ID')?.querySelector('.connect-beta')).toBeNull();
    expect(queryButton('Chat as guest')).not.toBeNull();
    expect(queryButton('Sign in with Swarm ID')).toBeNull();
    expect(queryButton('Add source')).toBeNull();
  });

  it("shows a chatting guest's name with Leave and the theme switcher, and no chat stamp", async () => {
    persistUserSession(nicknameLogin('Ada'));
    await openConnect(off());

    expect([...(dialog()?.querySelectorAll('section') ?? [])].map((part) => part.getAttribute('aria-label'))).toEqual([
      'ID',
    ]);
    expect(section('ID')?.textContent).toContain('Ada');
    expect(queryButton('Leave')).not.toBeNull();
    expect(section('ID')?.querySelector('[role="radiogroup"][aria-label="Theme"]')).not.toBeNull();
  });

  it('reads every part from the default gateway, as a fresh browser does, whatever this browser saved', async () => {
    localStorage.setItem('swarm-sources', SAVED_SOURCES);
    localStorage.setItem('swarm-routing', SAVED_ROUTING);
    mounted = connectPage({ config: off() });
    await settle();

    expect(seen.app!.sources.map(({ id }) => id)).toEqual(['event', 'backup']);
    expect(seen.app!.routing).toEqual(defaultRouting('event'));
    expect(seen.app!.parts).toEqual({ player: 'event', 'stream-list': 'event', previews: 'event', chat: 'event' });
  });

  it('leaves the saved choices as they were, so turning the setting on again brings them back', async () => {
    localStorage.setItem('swarm-sources', SAVED_SOURCES);
    localStorage.setItem('swarm-routing', SAVED_ROUTING);
    mounted = connectPage({ config: off() });
    await settle();

    seen.app!.setRouting(defaultRouting('backup'));
    seen.app!.addSource({ type: 'gateway', name: 'Another', url: 'https://another.example.org' });
    await settle();

    expect(localStorage.getItem('swarm-sources')).toBe(SAVED_SOURCES);
    expect(localStorage.getItem('swarm-routing')).toBe(SAVED_ROUTING);
    mounted.unmount();
    mounted = connectPage({ config: chatConfig() });
    await settle();
    expect(seen.app!.sources.map(({ id }) => id)).toContain('added-1');
  });

  it('has no My Swarm button on a site with no chat, since the panel would be empty', async () => {
    mounted = connectPage({ config: minimalConfig({ experimental: false }) });
    await settle();

    expect(queryButton('My Swarm')).toBeNull();
  });
});

describe('leaving the chat as a guest', () => {
  it('asks first, and forgets the name once confirmed', async () => {
    persistUserSession(nicknameLogin('Ada'));
    await openConnect();
    click(button('Leave'));
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Leave the chat as a guest?');
    click(button('Leave'));
    await settle();

    expect(seen.chatUser!.session).toBeNull();
    expect(dialog()?.querySelector('h2')?.textContent).toBe('My Swarm');
  });
});
