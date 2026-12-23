import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { Persona, PersonaFields } from '@ayko/contracts';
import { personaApi, roomApi } from '@/infrastructure/api';
import { Field, JsonView, QueryState, Section } from '@/presentation/components/common';
import { useAction } from '@/presentation/hooks/useAction';
import { formatDate } from '@/shared/format';
import { Button, Input, Select, Textarea } from '@/presentation/components/controls';

const NO_ROOM = '__none';
const VARIABLES = ['date', 'time', 'room', 'user', 'devices', 'language', 'length', 'address'];

function Editor({ persona }: { persona: Persona }) {
  const [draft, setDraft] = useState<PersonaFields>(persona);
  const [roomId, setRoomId] = useState(NO_ROOM);
  useEffect(() => setDraft(persona), [persona]);

  const rooms = useQuery({ queryKey: ['rooms'], queryFn: roomApi.list });
  const versions = useQuery({
    queryKey: ['personas', persona.id, 'versions'],
    queryFn: () => personaApi.versions(persona.id),
  });
  const preview = useQuery({
    queryKey: ['personas', 'preview', persona.id, draft, roomId],
    queryFn: () =>
      personaApi.preview(persona.id, { draft, roomId: roomId === NO_ROOM ? null : roomId }),
  });
  const set = (patch: Partial<PersonaFields>) => setDraft((current) => ({ ...current, ...patch }));
  const save = useAction(() => personaApi.update(persona.id, draft), {
    success: 'Personnalité enregistrée',
    invalidate: ['personas'],
  });
  const rollback = useAction((version: number) => personaApi.rollback(persona.id, version), {
    success: 'Version restaurée',
    invalidate: ['personas'],
  });

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <Field label="Nom">
          <Input value={draft.name} onChange={(event) => set({ name: event.target.value })} />
        </Field>
        <Field
          label="Prompt système"
          hint={`Variables : ${VARIABLES.map((name) => `{{${name}}}`).join(' ')}`}
        >
          <Textarea
            rows={12}
            value={draft.systemPrompt}
            onChange={(event) => set({ systemPrompt: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Langue">
            <Input
              value={draft.language}
              onChange={(event) => set({ language: event.target.value })}
            />
          </Field>
          <Field label="Longueur">
            <Select
              value={draft.responseLength}
              onValueChange={(value) =>
                set({ responseLength: value as PersonaFields['responseLength'] })
              }
              className="w-full"
            >
              <option value="short">Courte</option>
              <option value="normal">Normale</option>
              <option value="detailed">Détaillée</option>
            </Select>
          </Field>
          <Field label="Adresse">
            <Select
              value={draft.address}
              onValueChange={(value) => set({ address: value as PersonaFields['address'] })}
              className="w-full"
            >
              <option value="tu">Tutoiement</option>
              <option value="vous">Vouvoiement</option>
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            Enregistrer
          </Button>
        </div>
      </div>
      <div className="min-w-0 space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-semibold">Prompt final</h3>
            <Select
              value={roomId}
              onValueChange={setRoomId}
              aria-label="Pièce simulée"
              className="w-44"
            >
              <option value={NO_ROOM}>Sans pièce</option>
              {rooms.data?.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </Select>
          </div>
          {preview.data && <JsonView value={preview.data.prompt} />}
          {preview.data && preview.data.unknownVariables.length > 0 && (
            <p className="text-bad mt-1 text-sm">
              Variables inconnues : {preview.data.unknownVariables.join(', ')}
            </p>
          )}
        </div>
        <div>
          <h3 className="mb-2 font-semibold">Versions</h3>
          <ul className="divide-y rounded-md border text-sm">
            {versions.data?.map((version) => (
              <li key={version.id} className="flex items-center justify-between px-3 py-1.5">
                <span>
                  Version {version.version}, {formatDate(version.createdAt)}
                </span>
                {version.version !== persona.version && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => rollback.mutate(version.version)}
                  >
                    Restaurer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Ayko has a single personality: the default persona, edited here. Core keeps the persona model
 * (versions, per-room override) untouched.
 */
export function PersonalitySection() {
  const personas = useQuery({ queryKey: ['personas'], queryFn: personaApi.list });
  return (
    <Section
      title="Personnalité d'Ayko"
      intro="Son nom, son prompt système et sa façon de parler, dans toutes les pièces."
    >
      <QueryState query={personas}>
        {(data) => {
          const persona = data.find((item) => item.isDefault) ?? data[0];
          return persona ? <Editor key={persona.id} persona={persona} /> : null;
        }}
      </QueryState>
    </Section>
  );
}
