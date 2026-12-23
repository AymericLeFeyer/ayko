import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AgentEvent, AnthropicStatus, OllamaModel, Trace } from '@ayko/contracts';
import type { CloudChatProvider, LlmChatRequest } from '../src/domain/llm/LlmProvider.js';
import { claudeCost } from '../src/domain/llm/services/claudeModels.js';
import { toAnthropicMessages } from '../src/infrastructure/anthropic/AnthropicProvider.js';
import { answerOf, requestIdOf, startHarness, type Harness } from './harness.js';

describe('toAnthropicMessages', () => {
  it('pairs each tool result with the call before it and groups them in one turn', () => {
    const { system, messages } = toAnthropicMessages([
      { role: 'system', content: 'Tu es Ayko.' },
      { role: 'user', content: 'Allume le salon et la cuisine' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { name: 'light.turn_on', arguments: { room: 'salon' } },
          { name: 'light.turn_on', arguments: { room: 'cuisine' } },
        ],
      },
      { role: 'tool', content: 'ok salon', toolName: 'light.turn_on' },
      { role: 'tool', content: 'ok cuisine', toolName: 'light.turn_on' },
    ]);
    expect(system).toBe('Tu es Ayko.');
    expect(messages).toHaveLength(3);
    const calls = messages[1]!.content as { id: string; name: string }[];
    expect(calls.map((call) => call.name)).toEqual(['light_turn_on', 'light_turn_on']);
    const results = messages[2]!.content as { tool_use_id: string; content: string }[];
    expect(results.map((result) => result.tool_use_id)).toEqual(calls.map((call) => call.id));
    expect(results.map((result) => result.content)).toEqual(['ok salon', 'ok cuisine']);
  });
});

describe('claudeCost', () => {
  it('prices cache reads and writes apart', () => {
    const cost = claudeCost('claude-haiku-5-5', {
      input_tokens: 1000,
      output_tokens: 100,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 10_000,
    });
    // (1000 + 10000 × 0.1) × 0.10 $/M + 100 × 0.50 $/M
    expect(cost).toBeCloseTo(0.00025, 8);
  });
});

/** Speaks like Claude: one tool call, then a sentence once the result is back. */
class FakeClaude implements CloudChatProvider {
  requests: LlmChatRequest[] = [];

  async version() {
    return 'Claude Haiku 5.5';
  }

  async *chat(request: LlmChatRequest) {
    this.requests.push(request);
    const last = request.messages.at(-1);
    if (last?.role === 'tool') {
      yield { type: 'text' as const, text: 'Lumière du salon allumée.' };
    } else {
      yield {
        type: 'tool_call' as const,
        call: { name: 'light_turn_on', arguments: { room: 'salon' } },
      };
    }
    yield {
      type: 'done' as const,
      outputTokens: 20,
      inputTokens: 1000,
      evalDurationMs: 200,
      costUsd: 0.0001,
    };
  }
}

describe('Claude as a model', () => {
  let h: Harness;
  const fake = new FakeClaude();

  beforeAll(async () => {
    h = await startHarness({ createCloudProvider: () => fake });
  });
  afterAll(() => h.close());

  it('stays hidden until a key is set', async () => {
    const status = await h.api<AnthropicStatus>('GET', '/anthropic');
    expect(status.configured).toBe(false);
    const models = await h.api<OllamaModel[]>('GET', '/ollama/models');
    expect(models.some((model) => model.family === 'claude')).toBe(false);
  });

  it('lists Claude next to Ollama once the key is stored, never giving it back', async () => {
    const status = await h.api<AnthropicStatus>('PUT', '/anthropic', {
      apiKey: 'sk-ant-test-0123456789abcdef',
    });
    expect(status).toMatchObject({ configured: true, source: 'backoffice' });
    expect(JSON.stringify(status)).not.toContain('sk-ant');
    const models = await h.api<OllamaModel[]>('GET', '/ollama/models');
    expect(models.filter((model) => model.family === 'claude').map((m) => m.name)).toEqual([
      'claude-haiku-5-5',
      'claude-sonnet-5-5',
    ]);
    expect(models.some((model) => model.family !== 'claude')).toBe(true);
    const test = await h.api<{ ok: boolean }>('POST', '/anthropic/test');
    expect(test.ok).toBe(true);
  });

  it('runs tools through Claude and reports its cost, then the cache answers for free', async () => {
    const salon = await h.room('Salon');
    const done = (events: AgentEvent[]) => events.find((event) => event.type === 'answer.done');

    const first = await h.chat({
      text: 'Allume le salon',
      roomId: salon.id,
      model: 'claude-haiku-5-5',
    });
    expect(answerOf(first)).toContain('Lumière du salon allumée');
    const stats = done(first)?.type === 'answer.done' ? done(first)!.stats : null;
    expect(stats).toMatchObject({ provider: 'anthropic', inputTokens: 2000, cacheHit: false });
    expect(stats?.costUsd).toBeCloseTo(0.0002, 8);
    const trace = await h.api<Trace>('GET', `/traces/${requestIdOf(first)}`);
    expect(trace.toolCalls.map((call) => call.toolName)).toEqual(['light_turn_on']);
    expect(trace.costUsd).toBeCloseTo(0.0002, 8);

    const calls = fake.requests.length;
    const second = await h.chat({
      text: 'Allume le salon',
      roomId: salon.id,
      model: 'claude-haiku-5-5',
    });
    const replay = done(second)?.type === 'answer.done' ? done(second)!.stats : null;
    expect(replay).toMatchObject({ provider: 'cache', costUsd: 0, cacheHit: true });
    expect(fake.requests.length).toBe(calls);
  });

  it('forgets the key on request', async () => {
    const status = await h.api<AnthropicStatus>('PUT', '/anthropic', { apiKey: null });
    expect(status.configured).toBe(false);
  });
});
