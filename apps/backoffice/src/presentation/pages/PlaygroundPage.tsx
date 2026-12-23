import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { Stat as VibeStat } from 'vibe-design';
import { usePlaygroundRun, type Exchange } from '@/application/chat/usePlaygroundRun';
import { ollamaApi, personaApi, roomApi } from '@/infrastructure/api';
import { EmptyState, Field, Light, PageHeader, Panel } from '@/presentation/components/common';
import {
  CostStrip,
  formatCost,
  formatTokens,
  isCloudModel,
  providerOf,
  type Provider,
} from '@/presentation/components/provider';
import { formatMs, formatRate } from '@/shared/format';
import { Badge, Button, Checkbox, Select, Textarea } from '@/presentation/components/controls';

const DEFAULT = '__default';

function Choice(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  defaultLabel: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Field label={props.label} className="min-w-44 flex-1">
      <Select value={props.value} onValueChange={props.onChange} className="w-full">
        <option value={DEFAULT}>{props.defaultLabel}</option>
        {props.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function ExchangeView({ exchange }: { exchange: Exchange }) {
  const { stats } = exchange;
  const provider = stats ? providerOf(stats) : null;
  return (
    <article className="panel space-y-3 p-4">
      <p className="font-display text-base font-semibold">{exchange.question}</p>
      {exchange.steps.length > 0 && (
        <ol className="space-y-0.5 text-sm text-muted">
          {exchange.steps.map((step) => (
            <li key={step.stepId} className="flex items-center gap-2">
              <Light
                state={step.status === 'running' ? 'warn' : step.status === 'error' ? 'down' : 'up'}
                label={step.label}
              />
              {step.durationMs !== undefined && <span>{formatMs(step.durationMs)}</span>}
            </li>
          ))}
        </ol>
      )}
      {exchange.answer && <p className="whitespace-pre-wrap">{exchange.answer}</p>}
      {exchange.error && (
        <p role="alert" className="text-bad text-sm">
          {exchange.error}
        </p>
      )}
      {stats && (
        <>
          <CostStrip
            provider={provider}
            inputTokens={stats.inputTokens}
            outputTokens={stats.outputTokens}
            costUsd={stats.costUsd}
          />
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            {stats.cacheHit && <Badge variant="good">Raccourci mémorisé</Badge>}
            {stats.model && <span className="font-mono text-xs">{stats.model}</span>}
            <span>
              Premier jeton <span className="num text-text">{formatMs(stats.ttftMs)}</span>
            </span>
            <span className="num text-text">{formatRate(stats.tokensPerSecond)}</span>
            <span>
              Total <span className="num text-text">{formatMs(stats.durationMs)}</span>
            </span>
          </p>
        </>
      )}
      {exchange.requestId && !exchange.pending && (
        <Link className="text-sm text-hud hover:underline" to={`/traces/${exchange.requestId}`}>
          Voir la trace
        </Link>
      )}
    </article>
  );
}

/** Running totals of the conversation, to compare local, cloud and shortcuts at a glance. */
function SessionTotals({ exchanges }: { exchanges: Exchange[] }) {
  const done = exchanges.filter((exchange) => exchange.stats);
  if (!done.length) return null;
  const sum = (pick: (exchange: Exchange) => number | null | undefined) =>
    done.reduce((total, exchange) => total + (pick(exchange) ?? 0), 0);
  const count = (provider: Provider) =>
    done.filter((exchange) => exchange.stats && providerOf(exchange.stats) === provider).length;
  const cost = sum((exchange) => exchange.stats?.costUsd);
  const paid = count('anthropic') > 0;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <VibeStat label="Local" value={count('ollama')} color="var(--local)" sub="réponses Ollama" />
      <VibeStat
        label="Claude"
        value={count('anthropic')}
        color="var(--cloud)"
        sub="réponses cloud"
      />
      <VibeStat
        label="Raccourcis"
        value={count('cache')}
        color="var(--shortcut)"
        sub="sans modèle"
      />
      <VibeStat
        label="Jetons"
        value={formatTokens(
          sum((exchange) => exchange.stats?.inputTokens) +
            sum((exchange) => exchange.stats?.outputTokens),
        )}
        sub="entrée + sortie"
      />
      <VibeStat
        label="Coût total"
        value={formatCost(cost, paid ? 'anthropic' : 'ollama')}
        sub={paid ? 'facturé par Anthropic' : 'tout en local'}
      />
    </div>
  );
}

export function PlaygroundPage() {
  const replay = useLocation().state as { text?: string } | null;
  const [text, setText] = useState(replay?.text ?? '');
  const [model, setModel] = useState(DEFAULT);
  const [persona, setPersona] = useState(DEFAULT);
  const [room, setRoom] = useState(DEFAULT);
  const [bypassCache, setBypassCache] = useState(false);
  const { exchanges, confirm, send, cancel, answerConfirm, reset } = usePlaygroundRun();

  const models = useQuery({ queryKey: ['ollama', 'models'], queryFn: ollamaApi.models });
  const personas = useQuery({ queryKey: ['personas'], queryFn: personaApi.list });
  const rooms = useQuery({ queryKey: ['rooms'], queryFn: roomApi.list });
  const running = exchanges.at(-1)?.pending ?? false;

  useEffect(() => {
    window.scrollTo({ top: document.body.scrollHeight });
  }, [exchanges]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim() || running) return;
    void send({
      text,
      model: model === DEFAULT ? null : model,
      personaId: persona === DEFAULT ? null : persona,
      roomId: room === DEFAULT ? null : room,
      bypassCache,
    });
    setText('');
  };

  return (
    <>
      <PageHeader
        title="Terrain de jeu"
        intro="Parlez à Ayko comme depuis une tablette, et voyez chaque étape."
        actions={
          <Button variant="outline" size="sm" onClick={reset} disabled={running}>
            Nouvelle conversation
          </Button>
        }
      />
      <div className="flex flex-wrap gap-3">
        <Choice
          label="Modèle"
          value={model}
          onChange={setModel}
          defaultLabel="Rôle conversation"
          options={(models.data ?? []).map((item) => ({
            value: item.name,
            label: isCloudModel(item.name, item.family) ? `${item.name} · Claude` : item.name,
          }))}
        />
        <Choice
          label="Persona"
          value={persona}
          onChange={setPersona}
          defaultLabel="Persona de la pièce"
          options={(personas.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
        />
        <Choice
          label="Pièce simulée"
          value={room}
          onChange={setRoom}
          defaultLabel="Aucune pièce"
          options={(rooms.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
        />
      </div>

      <SessionTotals exchanges={exchanges} />

      <div className="space-y-4">
        {exchanges.length === 0 ? (
          <EmptyState title="Posez une question" hint="Par exemple : allume la lumière du salon." />
        ) : (
          exchanges.map((exchange) => <ExchangeView key={exchange.id} exchange={exchange} />)
        )}
      </div>

      {confirm && (
        <Panel className="flex flex-wrap items-center justify-between gap-3 border-warn/50">
          <p className="font-medium">{confirm.label}</p>
          <span className="flex gap-2">
            <Button onClick={() => answerConfirm(true)}>Oui</Button>
            <Button variant="outline" onClick={() => answerConfirm(false)}>
              Non
            </Button>
          </span>
        </Panel>
      )}

      <form
        onSubmit={submit}
        className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 space-y-2 rounded-xl border border-line bg-bg/90 p-3 backdrop-blur md:bottom-2"
      >
        <Textarea
          aria-label="Votre message"
          rows={2}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) submit(event);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={bypassCache} onCheckedChange={setBypassCache} />
            Ignorer les raccourcis
          </label>
          {running ? (
            <Button type="button" variant="outline" onClick={cancel}>
              Annuler la requête
            </Button>
          ) : (
            <Button type="submit" disabled={!text.trim()}>
              Envoyer
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
