import type { CloudModel } from '@ayko/contracts';

export interface ClaudeUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

/** Home requests are short: the small models, with thinking off, answer fastest. */
export const CLAUDE_MODELS: CloudModel[] = [
  { name: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', inputPrice: 0.1, outputPrice: 0.5 },
  { name: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', inputPrice: 2, outputPrice: 10 },
];

export const isClaudeModel = (model: string) => model.startsWith('claude-');

/** Cache writes cost 1.25× the input price, cache reads 0.1×. */
export function claudeCost(model: string, usage: ClaudeUsage): number | null {
  const prices = CLAUDE_MODELS.find((item) => item.name === model);
  if (!prices) return null;
  const input =
    usage.input_tokens +
    (usage.cache_creation_input_tokens ?? 0) * 1.25 +
    (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (input * prices.inputPrice + usage.output_tokens * prices.outputPrice) / 1_000_000;
}
