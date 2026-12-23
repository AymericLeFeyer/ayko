import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OllamaProvider, thinkTagSplitter } from '../src/infrastructure/ollama/OllamaProvider.js';

const CONNECT_TIMEOUT_MS = 100;
const MODEL_LOAD_MS = 400;

describe('OllamaProvider timeouts', () => {
  let server: Server;
  let url: string;
  let lastBody: Record<string, unknown> = {};

  beforeAll(async () => {
    // Like Ollama: no response headers at all until the model is loaded.
    server = createServer((request, response) => {
      if (request.url === '/api/version') {
        response.end(JSON.stringify({ version: 'test' }));
        return;
      }
      if (request.url === '/api/show') {
        let asked = '';
        request.on('data', (chunk: Buffer) => {
          asked += chunk.toString();
        });
        request.on('end', () => {
          const { model } = JSON.parse(asked) as { model: string };
          const capabilities = model === 'plain' ? ['completion', 'tools'] : ['thinking'];
          response.end(JSON.stringify({ capabilities }));
        });
        return;
      }
      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      request.on('end', () => {
        lastBody = JSON.parse(body) as Record<string, unknown>;
      });
      setTimeout(() => {
        response.write(`${JSON.stringify({ message: { content: 'Bonjour' } })}\n`);
        response.end(`${JSON.stringify({ done: true, eval_count: 1, eval_duration: 1000 })}\n`);
      }, MODEL_LOAD_MS);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it('lets a slow-loading model answer past the connection timeout', async () => {
    const provider = new OllamaProvider({
      url,
      headers: {},
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
    });
    const text: string[] = [];
    for await (const chunk of provider.chat({
      model: 'slow',
      messages: [{ role: 'user', content: 'Bonjour' }],
    })) {
      if (chunk.type === 'text') text.push(chunk.text);
    }
    expect(text.join('')).toBe('Bonjour');
  });

  it.each([
    ['-1', -1],
    ['0', 0],
    ['30m', '30m'],
  ])('sends keep_alive %s in the form Ollama accepts', async (keepAlive, expected) => {
    const provider = new OllamaProvider({
      url,
      headers: {},
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
    });
    const chat = provider.chat({ model: 'slow', messages: [], params: { keepAlive } });
    for await (const _chunk of chat);
    expect(lastBody.keep_alive).toBe(expected);
  });

  it.each([
    [false, false],
    [true, true],
    ['low', 'low'],
    [null, undefined],
  ] as const)('sends think %s only when the role sets it', async (think, expected) => {
    const provider = new OllamaProvider({
      url,
      headers: {},
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
    });
    const chat = provider.chat({ model: 'slow', messages: [], params: { think } });
    for await (const _chunk of chat);
    expect(lastBody.think).toBe(expected);
  });

  it('never sends think to a model without reasoning', async () => {
    const provider = new OllamaProvider({
      url,
      headers: {},
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
    });
    const chat = provider.chat({ model: 'plain', messages: [], params: { think: 'low' } });
    for await (const _chunk of chat);
    expect(lastBody.think).toBeUndefined();
  });

  it('still fails fast on a server that cannot be reached', async () => {
    const provider = new OllamaProvider({
      url: 'http://127.0.0.1:9',
      headers: {},
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
    });
    const chat = provider.chat({ model: 'any', messages: [] });
    await expect(chat.next()).rejects.toThrow();
  });
});

describe('thinkTagSplitter', () => {
  it('moves inline <think> reasoning out of the answer, even split across chunks', () => {
    const split = thinkTagSplitter();
    const chunks = [
      '<thi',
      'nk>\nLe ruban est allumé.\n</th',
      'ink>\nLes spots ',
      'sont allumés.',
    ].flatMap((chunk) => [...split(chunk)]);
    const text = chunks
      .filter((c) => c.type === 'text')
      .map((c) => ('text' in c ? c.text : ''))
      .join('');
    const thinking = chunks
      .filter((c) => c.type === 'thinking')
      .map((c) => ('text' in c ? c.text : ''))
      .join('');
    expect(text).toBe('Les spots sont allumés.');
    expect(thinking).toContain('Le ruban est allumé.');
  });
});
