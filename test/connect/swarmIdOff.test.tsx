// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { swarmIdUrl } from '../../src/config/runtimeConfig';
import { nicknameLogin } from '../../src/features/chat/auth/login';
import { persistUserSession } from '../../src/features/chat/auth/persistence';
import { button, click, dialog, type Mounted, queryButton, settle } from '../helpers/dom';
import { chatConfig, connectPage } from '../helpers/connectPage';
import { type FakeSwarmId, fakeSwarmId } from '../helpers/fakeSwarmId';

/** A deployment whose config.json names a Swarm ID site, with the experimental parts on. */
const namingSwarmId = () => chatConfig({ swarmId: { url: 'https://id.example.com' } });

let mounted: Mounted | null = null;
const realFetch = globalThis.fetch;

const section = (name: string) => dialog()?.querySelector(`section[aria-label="${name}"]`) ?? null;

/** My Swarm, opened on a page built as the app builds it, and the times the page loaded the Swarm ID library. */
async function openMySwarm(): Promise<unknown[]> {
  const loads: unknown[] = [];
  const swarmId = await fakeSwarmId();
  const counted: FakeSwarmId = {
    ...swarmId,
    load: (options) => {
      loads.push(options);
      return swarmId.load(options);
    },
  };
  mounted = connectPage({ config: namingSwarmId(), swarmId: counted });
  await settle();
  await settle();
  click(button(/^(My Swarm|Ada)/));
  await settle();
  return loads;
}

beforeEach(() => {
  localStorage.clear();
  globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  globalThis.fetch = realFetch;
  document.body.innerHTML = '';
});

describe('Swarm ID, off in this build whatever the config names', () => {
  it('is offered by no config', () => {
    expect(swarmIdUrl(namingSwarmId())).toBeNull();
  });

  it('offers no sign-in, opens no frame and never loads its library', async () => {
    const loads = await openMySwarm();

    expect(queryButton('Sign in with Swarm ID')).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
    expect(loads).toEqual([]);
    expect(section('ID')?.textContent).not.toContain('Swarm ID');
  });

  it('keeps the beta box for choosing the sources, with nothing of Swarm ID in it', async () => {
    await openMySwarm();

    const beta = section('ID')?.querySelector('.connect-beta');
    expect(beta).not.toBeNull();
    expect(beta?.textContent).not.toContain('Swarm ID');
    expect(beta?.textContent).toContain('your own Bee node');
  });

  it('shows a chatting guest no Chat stamp group, since the gateway pays for every message', async () => {
    persistUserSession(nicknameLogin('Ada'));
    await openMySwarm();

    expect(section('ID')?.textContent).toContain('Ada');
    expect(section('Chat stamp')).toBeNull();
  });
});
