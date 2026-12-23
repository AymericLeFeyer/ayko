import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  UserRound,
  Bookmark,
  Camera,
  Cpu,
  Flag,
  FlaskConical,
  History,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  Mic,
  ScrollText,
  Server,
  Settings,
  Sofa,
  Zap,
} from 'lucide-react';
import { Outlet } from 'react-router';
import {
  AppShell as VibeShell,
  SidebarSection,
  StatusRow,
  type NavItem,
  type Tone,
} from 'vibe-design';
import type { Metrics } from '@ayko/contracts';
import { authApi, systemApi } from '@/infrastructure/api';
import { useAdminSocket } from '@/presentation/hooks/useAdminSocket';
import { TABLETS_ENABLED } from '@/shared/features';

type Kind = Metrics['components'][number]['kind'];

const NAV: NavItem[] = [
  {
    to: '/',
    label: 'Tableau de bord',
    short: 'Bord',
    icon: LayoutDashboard,
    end: true,
    group: 'Supervision',
  },
  { to: '/journaux', label: 'Journaux', icon: ScrollText, group: 'Supervision', mobile: 'more' },
  { to: '/ollama', label: 'Modèles', icon: Cpu, group: 'Cerveau', mobile: 'more' },
  {
    to: '/terrain-de-jeu',
    label: 'Terrain de jeu',
    short: 'Essai',
    icon: FlaskConical,
    group: 'Cerveau',
  },
  {
    to: '/conversations',
    label: 'Conversations',
    short: 'Échanges',
    icon: MessagesSquare,
    group: 'Cerveau',
  },
  ...(TABLETS_ENABLED
    ? [
        {
          to: '/signalements',
          label: 'Signalements',
          icon: Flag,
          group: 'Cerveau',
          mobile: 'more',
        } as NavItem,
      ]
    : []),
  { to: '/mcp', label: 'Serveurs MCP', icon: Server, group: 'Maison', mobile: 'more' },
  {
    to: '/pieces',
    label: TABLETS_ENABLED ? 'Pièces et tablettes' : 'Pièces',
    short: 'Pièces',
    icon: Sofa,
    group: 'Maison',
  },
  { to: '/cameras', label: 'Caméras', icon: Camera, group: 'Maison', mobile: 'more' },
  { to: '/voix', label: 'Voix', icon: Mic, group: 'Maison', mobile: 'more' },
  { to: '/historique', label: 'Historique', icon: History, group: 'Mémoire', mobile: 'more' },
  { to: '/souvenirs', label: 'Mémoire', icon: Bookmark, group: 'Mémoire', mobile: 'more' },
  { to: '/raccourcis', label: 'Raccourcis', icon: Zap, group: 'Mémoire', mobile: 'more' },
  { to: '/reglages', label: 'Réglages', icon: Settings, bottom: true, mobile: 'more' },
];

const WATCHED: { kind: Kind; label: string }[] = [
  { kind: 'database', label: 'Base' },
  { kind: 'ollama', label: 'Ollama' },
  { kind: 'mcp', label: 'Serveurs MCP' },
  ...(TABLETS_ENABLED ? [{ kind: 'rooms' as const, label: 'Tablettes' }] : []),
];

const TONE_WORD: Record<Tone, string> = {
  good: 'en ligne',
  warn: 'dégradé',
  bad: 'en panne',
  off: 'aucun',
  info: '',
};

function toneFor(metrics: Metrics | undefined, kind: Kind): Tone {
  const components = metrics?.components.filter(
    (item) => item.kind === kind && item.status !== 'disabled',
  );
  if (!components?.length) return 'off';
  if (components.some((item) => item.status === 'down')) return 'bad';
  return components.some((item) => item.status === 'degraded') ? 'warn' : 'good';
}

export function AppShell({
  user,
  mock,
  authDisabled,
}: {
  user: string;
  mock: boolean;
  authDisabled: boolean;
}) {
  const connected = useAdminSocket();
  const client = useQueryClient();
  const metrics = useQuery({
    queryKey: ['metrics'],
    queryFn: systemApi.metrics,
    refetchInterval: 30_000,
  });

  const logout = async () => {
    await authApi.logout();
    await client.invalidateQueries({ queryKey: ['auth'] });
  };

  const logoutButton = authDisabled ? null : (
    <button
      type="button"
      aria-label="Se déconnecter"
      title="Se déconnecter"
      onClick={() => void logout()}
      className="text-muted transition hover:text-hud"
    >
      <LogOut size={13} />
    </button>
  );

  const sidebar = (
    <>
      <SidebarSection title="État">
        <StatusRow
          label="Temps réel"
          value={connected ? 'relié' : 'coupé'}
          tone={connected ? 'good' : 'warn'}
          pulse={!connected}
        />
        {WATCHED.map((item) => {
          const tone = toneFor(metrics.data, item.kind);
          return (
            <StatusRow
              key={item.kind}
              label={item.label}
              value={metrics.data ? TONE_WORD[tone] : '…'}
              tone={tone}
              pulse={tone === 'bad'}
            />
          );
        })}
      </SidebarSection>
      <div className="flex items-center gap-2">
        <UserRound size={12} className="shrink-0 text-hud" />
        <span className="min-w-0 truncate text-text/75">{user}</span>
        <span className="ml-auto">{logoutButton}</span>
      </div>
    </>
  );

  return (
    <VibeShell
      brand={{ name: 'Ayko', tagline: 'console de la maison', icon: '/favicon.svg' }}
      nav={NAV}
      sidebar={sidebar}
      actions={logoutButton}
    >
      <div className="space-y-6">
        {(!connected || mock) && (
          <div className="flex flex-wrap gap-2">
            {!connected && (
              <p role="status" className="chip border-warn/50 bg-warn/10 text-warn">
                Reconnexion à Ayko Core…
              </p>
            )}
            {mock && (
              <p className="chip border-hud/40 bg-hud/5 text-hud">
                Mode mock : Ollama et la maison sont simulés.
              </p>
            )}
          </div>
        )}
        <Outlet />
      </div>
    </VibeShell>
  );
}
