import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ScanBackdrop } from 'vibe-design';
import { authApi } from '@/infrastructure/api';
import { Field } from '@/presentation/components/common';
import { Button, Input } from '@/presentation/components/controls';

export function LoginPage(props: { needsSetup: boolean; onAuthenticated: () => void }) {
  const { needsSetup } = props;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const submit = useMutation({
    mutationFn: () => (needsSetup ? authApi.setup : authApi.login)({ username, password }),
    onSuccess: props.onAuthenticated,
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit.mutate();
  };

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden p-4">
      <ScanBackdrop />
      <form onSubmit={onSubmit} className="panel relative w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-12" />
          <div>
            <div className="label !text-hud/80">Console de la maison</div>
            <h1 className="glow font-display text-4xl font-semibold tracking-tight uppercase">
              Ayko
            </h1>
          </div>
        </div>
        <div>
          <p className="text-sm text-muted">
            {needsSetup
              ? 'Créez le compte administrateur. Il ne pourra plus être créé depuis cet écran.'
              : 'Connectez-vous pour administrer la maison.'}
          </p>
        </div>
        <Field label="Identifiant" htmlFor="username">
          <Input
            id="username"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </Field>
        <Field
          label="Mot de passe"
          htmlFor="password"
          hint={needsSetup ? '8 caractères minimum' : undefined}
        >
          <Input
            id="password"
            type="password"
            autoComplete={needsSetup ? 'new-password' : 'current-password'}
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {submit.isError && (
          <p role="alert" className="text-bad text-sm">
            {submit.error.message}
          </p>
        )}
        <Button type="submit" disabled={submit.isPending} className="w-full">
          {needsSetup ? 'Créer le compte' : 'Se connecter'}
        </Button>
      </form>
    </main>
  );
}
