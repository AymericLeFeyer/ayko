import Anthropic from '@anthropic-ai/sdk';
import type { LlmChatRequest, LlmChunk, LlmMessage } from '../../domain/llm/LlmProvider.js';
import { CLAUDE_MODELS, claudeCost } from '../../domain/llm/services/claudeModels.js';

/** Anthropic only accepts `[a-zA-Z0-9_-]` in tool names; MCP names may hold dots or spaces. */
function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function imageBlocks(images: string[] | undefined): Anthropic.ImageBlockParam[] {
  return (images ?? []).map((data) => ({
    type: 'image',
    source: { type: 'base64', media_type: 'image/jpeg', data },
  }));
}

/**
 * Ayko's history carries no tool call ids: they are rebuilt here, and each tool result is
 * paired, in order, with the calls of the assistant message before it.
 */
export function toAnthropicMessages(messages: LlmMessage[]) {
  const system: string[] = [];
  const out: Anthropic.MessageParam[] = [];
  let pending: { id: string; name: string }[] = [];
  let counter = 0;
  for (const message of messages) {
    if (message.role === 'system') {
      system.push(message.content);
    } else if (message.role === 'user') {
      pending = [];
      out.push({
        role: 'user',
        content: [...imageBlocks(message.images), { type: 'text', text: message.content || '…' }],
      });
    } else if (message.role === 'assistant') {
      const content: Anthropic.ContentBlockParam[] = [];
      if (message.content.trim()) content.push({ type: 'text', text: message.content });
      pending = (message.toolCalls ?? []).map((call) => ({
        id: `call_${++counter}`,
        name: call.name,
      }));
      (message.toolCalls ?? []).forEach((call, index) =>
        content.push({
          type: 'tool_use',
          id: pending[index]!.id,
          name: safeName(call.name),
          input: call.arguments,
        }),
      );
      if (content.length > 0) out.push({ role: 'assistant', content });
    } else {
      const index = pending.findIndex((call) => call.name === message.toolName);
      const call = index >= 0 ? pending.splice(index, 1)[0] : pending.shift();
      const block: Anthropic.ContentBlockParam = call
        ? { type: 'tool_result', tool_use_id: call.id, content: message.content }
        : {
            type: 'text',
            text: `Résultat de ${message.toolName ?? 'l’outil'} : ${message.content}`,
          };
      const last = out.at(-1);
      // Every result of one assistant turn must sit in a single user message.
      if (last?.role === 'user' && Array.isArray(last.content) && call) last.content.push(block);
      else out.push({ role: 'user', content: [block] });
    }
  }
  if (out[0]?.role !== 'user') out.unshift({ role: 'user', content: '…' });
  return { system: system.join('\n\n'), messages: out };
}

export class AnthropicProvider {
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 1 });
  }

  /** Cheapest possible check that the key works. */
  async version(signal?: AbortSignal) {
    const model = await this.client.models.retrieve(CLAUDE_MODELS[0]!.name, {}, { signal });
    return model.display_name;
  }

  async *chat(request: LlmChatRequest, signal?: AbortSignal): AsyncGenerator<LlmChunk> {
    const { system, messages } = toAnthropicMessages(request.messages);
    const names = new Map((request.tools ?? []).map((tool) => [safeName(tool.name), tool.name]));
    const tools: Anthropic.Tool[] = (request.tools ?? []).map((tool) => ({
      name: safeName(tool.name),
      description: tool.description.slice(0, 1024),
      input_schema: { type: 'object', ...tool.parameters } as Anthropic.Tool.InputSchema,
    }));
    // Thinking off: a light switch needs no reasoning, and it would cost seconds per turn.
    const thinking = (
      request.model.startsWith('claude-sonnet') ? { type: 'between_tools' } : { type: 'disabled' }
    ) as Anthropic.ThinkingConfigParam;
    const started = performance.now();
    const stream = this.client.messages.stream(
      {
        model: request.model,
        max_tokens: request.params?.maxTokens ?? 4096,
        system: system || undefined,
        messages,
        tools: tools.length > 0 ? tools : undefined,
        thinking,
        output_config: { effort: 'low' },
        cache_control: { type: 'ephemeral' },
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield { type: 'text', text: event.delta.text };
      }
    }
    const message = await stream.finalMessage();
    for (const block of message.content) {
      if (block.type === 'tool_use') {
        yield {
          type: 'tool_call',
          call: {
            name: names.get(block.name) ?? block.name,
            arguments: (block.input ?? {}) as Record<string, unknown>,
          },
        };
      }
    }
    yield {
      type: 'done',
      outputTokens: message.usage.output_tokens,
      inputTokens:
        message.usage.input_tokens +
        (message.usage.cache_creation_input_tokens ?? 0) +
        (message.usage.cache_read_input_tokens ?? 0),
      evalDurationMs: performance.now() - started,
      costUsd: claudeCost(request.model, message.usage),
      truncated: message.stop_reason === 'max_tokens',
    };
  }
}
