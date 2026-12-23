// Where an answer was computed (local Ollama, Claude in the cloud, or a shortcut) and what it cost.
import { Cloud, HardDrive, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from 'vibe-design';

export type Provider = 'ollama' | 'anthropic' | 'cache';

export const PROVIDER_LABEL: Record<Provider, string> = {
  ollama: 'Local',
  anthropic: 'Claude',
  cache: 'Raccourci',
};

const PROVIDER_COLOR: Record<Provider, string> = {
  ollama: 'var(--local)',
  anthropic: 'var(--cloud)',
  cache: 'var(--shortcut)',
};

const PROVIDER_ICON = { ollama: HardDrive, anthropic: Cloud, cache: Zap };

/** Claude models are served by the Core next to Ollama's, under their Anthropic name. */
export const isCloudModel = (name: string | null | undefined, family?: string | null) =>
  family === 'claude' || !!name?.startsWith('claude');

/** The provider given by the stats, else guessed from the model and the cache flag. */
export function providerOf(stats: {
  provider?: Provider | null;
  model?: string | null;
  cacheHit?: boolean;
}): Provider | null {
  if (stats.provider) return stats.provider;
  if (stats.cacheHit) return 'cache';
  if (!stats.model) return null;
  return isCloudModel(stats.model) ? 'anthropic' : 'ollama';
}

const usd = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});
const integer = new Intl.NumberFormat('fr-FR');

/** « gratuit » for the local model and the cache, dollars with 4 decimals for Claude. */
export function formatCost(costUsd: number | null | undefined, provider: Provider | null) {
  if (provider === 'ollama' || provider === 'cache') return 'gratuit';
  if (costUsd == null) return '–';
  return costUsd === 0 ? 'gratuit' : `${usd.format(costUsd)} $`;
}

export const formatTokens = (tokens: number | null | undefined) =>
  tokens == null ? '–' : integer.format(tokens);

export function ProviderBadge({ provider, className }: { provider: Provider; className?: string }) {
  const Icon = PROVIDER_ICON[provider];
  const color = PROVIDER_COLOR[provider];
  return (
    <span
      className={cx('chip w-fit gap-1.5 whitespace-nowrap', className)}
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
      }}
    >
      <Icon size={11} />
      {PROVIDER_LABEL[provider]}
    </span>
  );
}

function Figure({ label, value, color }: { label: string; value: ReactNode; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="label !text-[9.5px]">{label}</div>
      <div
        className="num truncate text-xl leading-tight font-semibold text-text"
        style={color ? { color } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

/**
 * The comparison strip: provider, tokens in and out, cost. Big figures, readable on a video frame.
 */
export function CostStrip(props: {
  provider: Provider | null;
  inputTokens: number | null | undefined;
  outputTokens: number | null | undefined;
  costUsd: number | null | undefined;
  className?: string;
}) {
  const { provider } = props;
  const color = provider ? PROVIDER_COLOR[provider] : undefined;
  const free = provider === 'ollama' || provider === 'cache';
  return (
    <div
      className={cx(
        'grid grid-cols-2 gap-x-5 gap-y-3 rounded-lg border px-4 py-3 sm:grid-cols-4',
        props.className,
      )}
      style={
        color
          ? {
              borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
              background: `color-mix(in srgb, ${color} 6%, transparent)`,
            }
          : undefined
      }
      aria-label="Fournisseur, jetons et coût"
    >
      <div className="min-w-0">
        <div className="label !text-[9.5px]">Fournisseur</div>
        <div className="mt-1">
          {provider ? <ProviderBadge provider={provider} className="text-[13px]" /> : '–'}
        </div>
      </div>
      <Figure label="Jetons d'entrée" value={formatTokens(props.inputTokens)} />
      <Figure label="Jetons de sortie" value={formatTokens(props.outputTokens)} />
      <Figure
        label="Coût"
        value={formatCost(props.costUsd, provider)}
        color={free ? 'var(--good)' : color}
      />
    </div>
  );
}
