import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Trace } from '@ayko/contracts';
import { modelSchema, withLiveContext } from '../src/application/agent/AgentService.js';
import { requestIdOf, startHarness, type Harness } from './harness.js';

describe('modelSchema', () => {
  const intent = {
    type: 'object',
    properties: { name: {}, area: {}, floor: {}, domain: {}, device_class: {} },
    required: ['name', 'floor'],
  };

  it('hides the parameters models invent on Home Assistant intents', () => {
    const schema = modelSchema('intent__HassTurnOn', intent);
    expect(Object.keys(schema.properties as object)).toEqual(['name', 'area', 'domain']);
    expect(schema.required).toEqual(['name']);
  });

  it('leaves other tools alone', () => {
    expect(modelSchema('light_turn_on', intent)).toBe(intent);
  });
});

describe('withLiveContext', () => {
  it('puts what changes before the request', () => {
    expect(withLiveContext(['Heure : 16:52', null], 'allume')).toBe(
      'Heure : 16:52\n\nDemande : allume',
    );
    expect(withLiveContext([null], 'allume')).toBe('allume');
  });
});

describe('prompt cache', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  });
  afterAll(() => h.close());

  it('sends the same system prompt from one request to the next', async () => {
    const salon = await h.room('Salon');
    const prompts: string[] = [];
    for (const text of ['Quelle température au salon ?', 'Et dans la cuisine ?']) {
      const events = await h.chat({ text, roomId: salon.id, bypassCache: true });
      const trace = await h.api<Trace>('GET', `/traces/${requestIdOf(events)}`);
      const messages = (trace.prompt as { messages: { role: string; content: string }[] }).messages;
      prompts.push(messages[0]!.content);
      const last = messages[messages.length - 1]!;
      expect(last.content).toContain('Date et heure');
      expect(last.content.endsWith(`Demande : ${text}`)).toBe(true);
    }
    expect(prompts[0]).not.toContain('Date et heure');
    expect(prompts[1]).toBe(prompts[0]);
  });
});
