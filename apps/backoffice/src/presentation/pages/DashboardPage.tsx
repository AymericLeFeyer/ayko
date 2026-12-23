import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Check,
  Cpu,
  Database,
  MessagesSquare,
  Server,
  Tablet,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router';
import {
  BriefTag,
  Indices,
  Panel,
  ScanBackdrop,
  Stat as VibeStat,
  STATUS,
  StatusDot,
  type HudTone,
} from 'vibe-design';
import type { ComponentHealth, Metrics } from '@ayko/contracts';
import { systemApi } from '@/infrastructure/api';
import {
  EmptyState,
  HostLoad,
  Light,
  PageHeader,
  QueryState,
  Section,
  type Led,
} from '@/presentation/components/common';
import { formatCost, ProviderBadge, providerOf } from '@/presentation/components/provider';
import { useAction } from '@/presentation/hooks/useAction';
import { TABLETS_ENABLED } from '@/shared/features';
import { formatDate, formatMs, formatPercent, formatRate } from '@/shared/format';
import {
  Badge,
  Button,
  buttonClass,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/presentation/components/controls';

const LED: Record<ComponentHealth['status'], Led> = {
  up: 'up',
  degraded: 'warn',
  down: 'down',
  disabled: 'off',
};

function SetupChecklist() {
  const wizard = useQuery({ queryKey: ['wizard'], queryFn: systemApi.wizard });
  const finish = useAction(() => systemApi.completeWizard(), { invalidate: ['wizard'] });
  if (!wizard.data || wizard.data.completed) return null;
  const steps = [
    { done: wizard.data.hasEndpoint, label: 'Ajouter un endpoint Ollama', to: '/ollama' },
    {
      done: wizard.data.hasConversationModel,
      label: 'Choisir le modèle de conversation',
      to: '/ollama',
    },
    { done: wizard.data.hasMcpServer, label: 'Brancher un serveur MCP', to: '/mcp' },
    { done: wizard.data.hasRoom, label: 'Créer une pièce', to: '/pieces' },
  ];
  return (
    <Section
      title="Premier démarrage"
      actions={
        <Button variant="ghost" size="sm" onClick={() => finish.mutate()}>
          Terminer l'assistant
        </Button>
      }
    >
      <ol className="space-y-2">
        {steps.map((step, index) => (
          <li key={step.label} className="flex items-center gap-3">
            <span className="num w-5 text-center text-hud">
              {step.done ? <Check className="size-4 text-good" /> : index + 1}
            </span>
            <Link to={step.to} className="hover:text-hud">
              {step.label}
            </Link>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const TONE: Record<ComponentHealth['status'], HudTone> = {
  up: 'good',
  degraded: 'warn',
  down: 'bad',
  disabled: 'none',
};

const WORD: Record<ComponentHealth['status'], string> = {
  up: 'En ligne',
  degraded: 'Dégradé',
  down: 'En panne',
  disabled: 'Coupé',
};

const KIND_ICON = { database: Database, ollama: Cpu, mcp: Server, rooms: Tablet };

/** The house scan: Ayko in the middle, every component around it, linked by a line. */
function HouseScan({ components }: { components: ComponentHealth[] }) {
  const placed = components.map((component, index) => {
    const angle = (index / Math.max(components.length, 1)) * 2 * Math.PI - Math.PI / 2;
    return { component, x: 50 + 36 * Math.cos(angle), y: 50 + 34 * Math.sin(angle) };
  });
  return (
    <section
      className="panel relative min-h-[440px] overflow-hidden p-0"
      aria-label="Scan de la maison"
    >
      <ScanBackdrop label="Scan // maison" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {placed.map(({ component, x, y }) => (
          <line
            key={component.id}
            x1="50%"
            y1="50%"
            x2={`${x}%`}
            y2={`${y}%`}
            stroke={STATUS[TONE[component.status]]}
            strokeOpacity={0.55}
            strokeWidth={1}
            strokeDasharray="4 4"
            className={component.status === 'up' ? 'dash' : undefined}
          />
        ))}
        <circle cx="50%" cy="50%" r="34%" fill="none" stroke="var(--line)" strokeDasharray="2 6" />
      </svg>
      <div className="absolute top-1/2 left-1/2 grid size-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-hud/50 bg-hud/10 shadow-[0_0_40px_-8px_var(--hud)]">
        <img src="/favicon.svg" alt="" className="size-12" />
      </div>
      {placed.map(({ component, x, y }) => {
        const Icon = KIND_ICON[component.kind];
        const tone = TONE[component.status];
        return (
          <div
            key={component.id}
            className="hud-tag absolute w-36 -translate-x-1/2 -translate-y-1/2 rounded-md px-2.5 py-1.5"
            style={{
              left: `clamp(4.75rem, ${x}%, calc(100% - 4.75rem))`,
              top: `${y}%`,
              ['--c' as string]: STATUS[tone],
            }}
            title={component.detail ?? undefined}
          >
            <div className="flex items-center gap-1.5">
              <Icon size={13} className="shrink-0 text-hud" />
              <span className="min-w-0 truncate text-[12.5px] font-semibold">{component.name}</span>
              <span className="ml-auto">
                <StatusDot tone={tone} size={6} />
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-muted uppercase">
              <span style={{ color: STATUS[tone] }}>{WORD[component.status]}</span>
              <span className="ml-auto">{formatMs(component.latencyMs)}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function worst(components: ComponentHealth[]): HudTone {
  const live = components.filter((item) => item.status !== 'disabled');
  if (!live.length) return 'none';
  if (live.some((item) => item.status === 'down')) return 'bad';
  return live.some((item) => item.status === 'degraded') ? 'warn' : 'good';
}

function Brief({ data }: { data: Metrics }) {
  const live = data.components.filter((item) => item.status !== 'disabled');
  const up = live.filter((item) => item.status === 'up').length;
  const errorRate = data.requests24h ? data.errors24h / data.requests24h : null;
  const shortcutRate = data.cacheHitRate;
  return (
    <Panel title="En bref">
      <div className="grid gap-2 sm:grid-cols-2">
        <BriefTag
          wide
          icon={Activity}
          label="Composants"
          tone={worst(data.components)}
          color="var(--hud)"
          text={
            live.length
              ? `${up} sur ${live.length} en ligne${data.queueDepth ? `, ${data.queueDepth} en file` : ''}.`
              : 'Aucun composant actif.'
          }
        />
        <BriefTag
          icon={MessagesSquare}
          label="Requêtes"
          tone={data.requests24h ? 'good' : 'none'}
          word={`${data.requests24h} / 24 h`}
          color="var(--local)"
          text={`Débit moyen ${formatRate(data.avgTokensPerSecond)}.`}
        />
        <BriefTag
          icon={AlertTriangle}
          label="Erreurs"
          tone={
            data.errors24h === 0 ? 'good' : errorRate !== null && errorRate > 0.1 ? 'bad' : 'warn'
          }
          word={`${data.errors24h} / 24 h`}
          color="var(--bad)"
          text={data.recentErrors[0]?.message ?? 'Rien à signaler.'}
        />
        <BriefTag
          wide
          icon={Zap}
          label="Raccourcis"
          tone={shortcutRate === null ? 'none' : 'good'}
          word={formatPercent(shortcutRate)}
          color="var(--shortcut)"
          text="Part des demandes servies sans modèle, donc gratuites et instantanées."
        />
      </div>
    </Panel>
  );
}

function Scores({ data }: { data: Metrics }) {
  const live = data.components.filter((item) => item.status !== 'disabled');
  const health = live.length
    ? (live.reduce(
        (sum, item) => sum + (item.status === 'up' ? 1 : item.status === 'degraded' ? 0.5 : 0),
        0,
      ) /
        live.length) *
      100
    : null;
  const reliability = data.requests24h ? (1 - data.errors24h / data.requests24h) * 100 : null;
  const shortcuts = data.cacheHitRate === null ? null : data.cacheHitRate * 100;
  return (
    <Panel title="Indices">
      <Indices
        items={[
          {
            key: 'health',
            label: 'Santé',
            value: health,
            color: 'var(--good)',
            explain: (
              <>
                <p>
                  Un composant <b>en ligne</b> compte 1, <b>dégradé</b> 0,5, <b>en panne</b> 0 ; les
                  composants coupés ne comptent pas.
                </p>
                <p>
                  Ici : <b>{live.filter((item) => item.status === 'up').length}</b> en ligne sur{' '}
                  <b>{live.length}</b>.
                </p>
              </>
            ),
          },
          {
            key: 'reliability',
            label: 'Fiabilité',
            value: reliability,
            color: 'var(--hud)',
            explain: (
              <p>
                Part des requêtes des dernières 24 heures terminées sans erreur :{' '}
                <b>{data.requests24h - data.errors24h}</b> sur <b>{data.requests24h}</b>.
              </p>
            ),
          },
          {
            key: 'shortcuts',
            label: 'Raccourcis',
            value: shortcuts,
            color: 'var(--shortcut)',
            explain: (
              <p>
                Part des requêtes rejouées depuis un raccourci, sans appeler de modèle :{' '}
                <b>{formatPercent(data.cacheHitRate)}</b>.
              </p>
            ),
          },
        ]}
      />
    </Panel>
  );
}

/** Tablets on hold: their health would only ever read « aucun ». */
const shown = (data: Metrics): Metrics =>
  TABLETS_ENABLED
    ? data
    : { ...data, components: data.components.filter((item) => item.kind !== 'rooms') };

export function DashboardPage() {
  const metrics = useQuery({
    queryKey: ['metrics'],
    queryFn: systemApi.metrics,
    refetchInterval: 30_000,
  });
  return (
    <>
      <PageHeader title="Tableau de bord" />
      <SetupChecklist />
      <QueryState query={metrics}>
        {(all) => {
          const data = shown(all);
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <HouseScan components={data.components} />
                <div className="space-y-4">
                  <Brief data={data} />
                  <Scores data={data} />
                </div>
              </div>

              <Section title="Composants">
                <ul className="-mx-4 divide-y divide-line-soft">
                  {data.components.map((component) => (
                    <li key={component.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
                      <Light state={LED[component.status]} />
                      <span className="font-medium">{component.name}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted">
                        {component.detail}
                      </span>
                      {component.host && <HostLoad host={component.host} />}
                      <span className="num text-sm text-muted">
                        {formatMs(component.latencyMs)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <VibeStat label="Requêtes 24 h" value={data.requests24h} />
                <VibeStat label="Erreurs 24 h" value={data.errors24h} />
                <VibeStat label="Débit moyen" value={formatRate(data.avgTokensPerSecond)} />
                <VibeStat label="Raccourcis utilisés" value={formatPercent(data.cacheHitRate)} />
                <VibeStat label="En file d'attente" value={data.queueDepth} />
              </div>

              <Section title="Requêtes récentes">
                {data.recentRequests.length === 0 ? (
                  <EmptyState
                    title="Aucune requête pour l'instant"
                    action={
                      <Link className={buttonClass('outline', 'sm')} to="/terrain-de-jeu">
                        Essayer le terrain de jeu
                      </Link>
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Demande</TableHead>
                        <TableHead>Pièce</TableHead>
                        <TableHead>Modèle</TableHead>
                        <TableHead>Durée</TableHead>
                        <TableHead>Débit</TableHead>
                        <TableHead>Coût</TableHead>
                        <TableHead>État</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.recentRequests.map((request) => {
                        const provider = providerOf(request);
                        return (
                          <TableRow key={request.requestId}>
                            <TableCell className="max-w-72 truncate">
                              <Link className="hover:text-hud" to={`/traces/${request.requestId}`}>
                                {request.text}
                              </Link>
                            </TableCell>
                            <TableCell>{request.roomName ?? '–'}</TableCell>
                            <TableCell>
                              <span className="flex items-center gap-2">
                                {provider && <ProviderBadge provider={provider} />}
                                <span className="max-w-40 truncate text-xs text-muted">
                                  {request.cacheHit ? '' : (request.model ?? '')}
                                </span>
                              </span>
                            </TableCell>
                            <TableCell className="num">{formatMs(request.durationMs)}</TableCell>
                            <TableCell className="num">
                              {formatRate(request.tokensPerSecond)}
                            </TableCell>
                            <TableCell className="num">
                              {formatCost(request.costUsd, provider)}
                            </TableCell>
                            <TableCell>
                              {request.cacheHit ? (
                                <Badge variant="good">Raccourci</Badge>
                              ) : (
                                <RequestStatus status={request.status} />
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Section>

              {data.recentErrors.length > 0 && (
                <Section title="Erreurs récentes">
                  <ul className="-mx-4 divide-y divide-line-soft">
                    {data.recentErrors.map((error) => (
                      <li key={error.id} className="px-4 py-2 text-sm">
                        <span className="text-muted">
                          {formatDate(error.ts)}, {error.component} :
                        </span>{' '}
                        {error.message}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          );
        }}
      </QueryState>
    </>
  );
}

const STATUS_LABEL = {
  running: 'En cours',
  done: 'Terminée',
  error: 'Erreur',
  cancelled: 'Annulée',
};

export const RequestStatus = ({ status }: { status: keyof typeof STATUS_LABEL }) => (
  <Badge variant={status === 'error' ? 'destructive' : 'outline'}>{STATUS_LABEL[status]}</Badge>
);
