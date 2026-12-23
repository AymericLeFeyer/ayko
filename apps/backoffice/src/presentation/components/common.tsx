import type { UseQueryResult } from '@tanstack/react-query';
import type { HostMetrics } from '@ayko/contracts';
import { RefreshCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import {
  cx,
  PageHeader as VibePageHeader,
  Panel as VibePanel,
  StatusDot,
  type HudTone,
} from 'vibe-design';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Skeleton,
} from '@/presentation/components/controls';

const KICKER: Record<string, string> = {
  '': 'Supervision',
  journaux: 'Supervision',
  ollama: 'Cerveau',
  personas: 'Cerveau',
  'terrain-de-jeu': 'Cerveau',
  conversations: 'Cerveau',
  signalements: 'Cerveau',
  traces: 'Cerveau',
  mcp: 'Maison',
  pieces: 'Maison',
  cameras: 'Maison',
  voix: 'Maison',
  historique: 'Mémoire',
  souvenirs: 'Mémoire',
  raccourcis: 'Mémoire',
  reglages: 'Système',
};

/** Vibe Design page header; the kicker is the menu family of the page. */
export function PageHeader(props: { title: string; intro?: string; actions?: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <header className="space-y-1.5">
      <VibePageHeader
        title={props.title}
        kicker={KICKER[pathname.split('/')[1] ?? '']}
        right={props.actions}
      />
      {props.intro && <p className="max-w-3xl text-sm text-muted">{props.intro}</p>}
    </header>
  );
}

/** A Vibe panel with its title, an intro line and actions on the right. */
export function Section(props: {
  title: string;
  intro?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <VibePanel title={props.title} right={props.actions} className={props.className}>
      {props.intro && <p className="-mt-1 mb-3 text-sm text-muted">{props.intro}</p>}
      {props.children}
    </VibePanel>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('panel p-4', className)}>{children}</div>;
}

export type Led = 'up' | 'warn' | 'down' | 'off';

const LED_TONE: Record<Led, HudTone> = { up: 'good', warn: 'warn', down: 'bad', off: 'none' };

export const Light = ({ state, label }: { state: Led; label?: string }) => (
  <span className="inline-flex items-center gap-2">
    <StatusDot tone={LED_TONE[state]} size={7} />
    {label && <span>{label}</span>}
  </span>
);

function Meter({ label, percent }: { label: string; percent: number | null }) {
  const color =
    percent === null
      ? 'var(--faint)'
      : percent >= 90
        ? 'var(--bad)'
        : percent >= 75
          ? 'var(--warn)'
          : 'var(--good)';
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span className="label">{label}</span>
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-line-soft" aria-hidden>
        <span
          className="block h-full"
          style={{ width: `${percent ?? 0}%`, background: color, boxShadow: `0 0 6px ${color}` }}
        />
      </span>
      <span className="num w-10 text-right">
        {percent === null ? '–' : `${Math.round(percent)} %`}
      </span>
    </span>
  );
}

/** Load of the machine running Ollama, read from its node_exporter. */
export const HostLoad = ({ host }: { host: HostMetrics }) => (
  <span className="inline-flex gap-3 whitespace-nowrap">
    <Meter label="CPU" percent={host.cpuPercent} />
    <Meter label="RAM" percent={host.memoryPercent} />
  </span>
);

export function EmptyState(props: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line p-8 text-center text-muted">
      <p className="font-medium text-text">{props.title}</p>
      {props.hint && <p className="mt-1 text-sm">{props.hint}</p>}
      {props.action && <div className="mt-3">{props.action}</div>}
    </div>
  );
}

/** Loading, error and empty handling shared by every data screen. */
export function QueryState<T>(props: {
  query: UseQueryResult<T>;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { query } = props;
  if (query.isPending) {
    return (
      <div className="space-y-2" aria-busy="true">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-2/3" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="rounded-lg border border-bad/50 bg-bad/5 p-4" role="alert">
        <p className="font-medium text-bad">Chargement impossible</p>
        <p className="text-sm text-muted">{query.error.message}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void query.refetch()}>
          <RefreshCw /> Réessayer
        </Button>
      </div>
    );
  }
  if (props.isEmpty?.(query.data) && props.empty) return <>{props.empty}</>;
  return <>{props.children(query.data)}</>;
}

/** Wraps its control in a <label>; `group` is for several controls sharing one caption. */
export function Field(props: {
  label: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
  group?: boolean;
}) {
  const className = cx('block space-y-1.5', props.className);
  const body = (
    <>
      <span className="label">{props.label}</span>
      <span className="block">{props.children}</span>
      {props.hint && <span className="block text-xs text-muted">{props.hint}</span>}
    </>
  );
  if (props.group) {
    return (
      <div role="group" aria-label={props.label} className={className}>
        {body}
      </div>
    );
  }
  return (
    <label htmlFor={props.htmlFor} className={className}>
      {body}
    </label>
  );
}

export function NumberField(props: {
  label: string;
  hint?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  step?: number;
  min?: number;
}) {
  return (
    <Field label={props.label} hint={props.hint}>
      <Input
        type="number"
        step={props.step}
        min={props.min}
        value={props.value ?? ''}
        placeholder="Par défaut"
        onChange={(event) =>
          props.onChange(event.target.value === '' ? null : Number(event.target.value))
        }
      />
    </Field>
  );
}

export function ConfirmButton(props: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  trigger: (open: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {props.trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            <DialogDescription>{props.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setOpen(false);
                props.onConfirm();
              }}
            >
              {props.confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export const JsonView = ({ value, className }: { value: unknown; className?: string }) => (
  <pre
    className={cx(
      'max-h-96 overflow-auto rounded-md border border-line-soft bg-panel-2 p-3 font-mono text-xs break-words whitespace-pre-wrap',
      className,
    )}
  >
    {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
  </pre>
);

export const Stat = (props: { label: string; value: ReactNode }) => (
  <div className="min-w-0">
    <p className="label">{props.label}</p>
    <p className="num text-2xl font-semibold text-text">{props.value}</p>
  </div>
);

export function KeyValueEditor(props: {
  label: string;
  hint?: string;
  existingKeys: string[];
  value: { key: string; value: string }[];
  onChange: (value: { key: string; value: string }[]) => void;
  keyPlaceholder: string;
}) {
  const { value, onChange } = props;
  const update = (index: number, patch: Partial<{ key: string; value: string }>) =>
    onChange(value.map((item, at) => (at === index ? { ...item, ...patch } : item)));
  return (
    <Field group label={props.label} hint={props.hint}>
      {props.existingKeys.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {props.existingKeys.map((key) => (
            <Badge variant="secondary" key={key}>
              {key} : enregistré
            </Badge>
          ))}
        </div>
      )}
      <div className="space-y-2">
        {value.map((item, index) => (
          <div className="flex gap-2" key={index}>
            <Input
              aria-label="Nom"
              placeholder={props.keyPlaceholder}
              value={item.key}
              onChange={(event) => update(index, { key: event.target.value })}
            />
            <Input
              aria-label="Valeur"
              type="password"
              autoComplete="off"
              placeholder="Valeur"
              value={item.value}
              onChange={(event) => update(index, { value: event.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange(value.filter((_, at) => at !== index))}
            >
              Retirer
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...value, { key: '', value: '' }])}
        >
          Ajouter
        </Button>
      </div>
    </Field>
  );
}

export const pairsToMap = (pairs: { key: string; value: string }[]) =>
  pairs.length === 0
    ? undefined
    : Object.fromEntries(pairs.filter((pair) => pair.key).map((pair) => [pair.key, pair.value]));
