import { afterEach, describe, expect, it } from 'vitest';
import { createContainer } from '../src/container.js';
import { buildServer } from '../src/presentation/http/server.js';
import { loadEnv } from '../src/shared/env.js';

const opened: { close: () => Promise<void> }[] = [];

async function core(auth: 'on' | 'off' | undefined) {
  const env = loadEnv({
    AYKO_MOCK: 'true',
    AYKO_FAKE_OLLAMA_PORT: '0',
    AYKO_LOG_LEVEL: 'error',
    ...(auth ? { AYKO_AUTH: auth } : {}),
  });
  const container = await createContainer(env, { databaseFile: ':memory:' });
  const app = await buildServer(container);
  opened.push({
    close: async () => {
      await app.close();
      await container.stop();
    },
  });
  return app;
}

afterEach(async () => {
  for (const item of opened.splice(0)) await item.close();
});

describe('AYKO_AUTH', () => {
  it('requires a login by default', async () => {
    const app = await core(undefined);
    expect((await app.inject({ url: '/api/v1/auth/me' })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/v1/rooms' })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/v1/setup/status' })).json().authDisabled).toBe(false);
  });

  it('opens the backoffice without login when off', async () => {
    const app = await core('off');
    expect((await app.inject({ url: '/api/v1/setup/status' })).json().authDisabled).toBe(true);
    expect((await app.inject({ url: '/api/v1/auth/me' })).json()).toEqual({
      id: null,
      name: 'local',
    });
    expect((await app.inject({ url: '/api/v1/rooms' })).statusCode).toBe(200);
  });

  it('keeps tablet routes behind their device token', async () => {
    const app = await core('off');
    expect((await app.inject({ url: '/api/v1/device/config' })).statusCode).toBe(401);
  });
});
