// The conversation screen of apps/display/src/presentation/screens.tsx (ConversationScreen and
// ConfirmOverlay), inside a framed box of the playground. Dropped: the « Accueil » and « Signaler »
// buttons, the voice button and the inactivity timer, which only make sense on a real tablet.
import { ArrowDown, Send, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { ScreenState } from '@ayko/contracts';
import { BlockActions, BlockView } from './blocks/registry';
import { Markdown } from './Markdown';
import { Orb } from './Orb';
import type { Exchange, PendingConfirm, Session, Step } from './session';
import './tablet.css';

/** One line only: the latest step, or the state of the screen before the first step. */
function ActivityLine({ steps, status }: { steps: Step[]; status: string }) {
  const step = steps.at(-1);
  if (!step) {
    return (
      <p className="status" role="status">
        {status}
      </p>
    );
  }
  return (
    <ol className="log" aria-label="Ce qu'Ayko fait">
      <li className={`step step-${step.status}`}>
        <span className="step-dot" />
        <span className="step-label">{step.label}</span>
        {step.durationMs !== undefined && <small>{Math.round(step.durationMs)} ms</small>}
      </li>
    </ol>
  );
}

function ExchangeView({ exchange }: { exchange: Exchange }) {
  return (
    <article className="exchange">
      <p className="message message-user">{exchange.question}</p>
      {exchange.answer && (
        <div className="message message-ayko">
          <Markdown text={exchange.answer} />
        </div>
      )}
      {exchange.error && (
        <p role="alert" className="message exchange-error">
          {exchange.error}
        </p>
      )}
    </article>
  );
}

const END_MARGIN_PX = 80;

/** The screen of a 10-inch tablet, in CSS pixels; the view is drawn at this size, then scaled. */
const LANDSCAPE = { width: 1280, height: 800 };
const PORTRAIT = { width: 800, height: 1280 };
const PORTRAIT_BELOW_PX = 640;

/** Fits the tablet screen into the width of the page, so the layout stays the one of a tablet. */
function useScreenFit() {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(LANDSCAPE.width);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const screen = width < PORTRAIT_BELOW_PX ? PORTRAIT : LANDSCAPE;
  return { frame, screen, scale: width / screen.width };
}

const STATUS_LABEL: Record<ScreenState, string> = {
  idle: 'À votre écoute',
  awake: 'À votre écoute',
  listening: 'Je vous écoute',
  thinking: 'Je réfléchis',
  answering: 'Je réponds',
  error: 'Un problème est survenu',
};

function ConfirmOverlay(props: { confirm: PendingConfirm; onAnswer: (accepted: boolean) => void }) {
  const { confirm, onAnswer } = props;
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const update = () =>
      setRemaining(
        Math.max(0, Math.round((new Date(confirm.expiresAt).getTime() - Date.now()) / 1000)),
      );
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [confirm.expiresAt]);
  return (
    <div className="overlay" role="alertdialog" aria-label={confirm.label}>
      <p className="overlay-question">{confirm.label}</p>
      <div className="overlay-actions">
        <button className="button button-large button-primary" onClick={() => onAnswer(true)}>
          Oui
        </button>
        <button className="button button-large" onClick={() => onAnswer(false)}>
          Non
        </button>
      </div>
      <p className="overlay-timer">{remaining} s</p>
    </div>
  );
}

export function TabletView(props: {
  session: Session;
  busy: boolean;
  confirm: PendingConfirm | null;
  suggestions: string[];
  onSend: (text: string) => void;
  onTyping: () => void;
  onCancel: () => void;
  onAnswerConfirm: (accepted: boolean) => void;
}) {
  const { session, busy, onSend } = props;
  const { exchanges } = session;
  const { frame, screen, scale } = useScreenFit();
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [atEnd, setAtEnd] = useState(true);

  const scrollToEnd = () => {
    const element = list.current;
    if (element) element.scrollTop = element.scrollHeight;
  };

  // Follow the stream only while the reader is at the end: scrolling up must hold still.
  useLayoutEffect(() => {
    if (following.current) scrollToEnd();
  }, [exchanges]);

  const onScroll = () => {
    const element = list.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    following.current = distance < END_MARGIN_PX;
    setAtEnd(following.current);
  };

  const jumpToEnd = () => {
    following.current = true;
    setAtEnd(true);
    scrollToEnd();
  };

  const say = (value: string) => {
    if (busy || !value.trim()) return;
    onSend(value.trim());
    jumpToEnd();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || !text.trim()) return;
    say(text);
    setText('');
  };

  // Core goes back to idle after each answer; the conversation stays on screen.
  const state = session.screen === 'idle' ? 'awake' : session.screen;

  return (
    <div ref={frame} className="ayko-tablet-frame" style={{ height: screen.height * scale }}>
      <div
        className="ayko-tablet"
        aria-label="Vue tablette"
        style={{ ...screen, transform: `scale(${scale})` }}
      >
        <BlockActions.Provider value={(action) => say(action.text)}>
          <div className="conversation">
            <div className="stage">
              <div className="orbit-center">
                <Orb state={state} pulse={session.keystrokes} size="var(--orb)" />
              </div>
              {session.satellites.map(({ id, slot, block }) => (
                <div key={id} className="satellite" data-slot={slot}>
                  <div className="satellite-body">
                    <BlockView block={block} />
                  </div>
                </div>
              ))}
              <div className="thread">
                <div ref={list} className="exchanges" onScroll={onScroll}>
                  {exchanges.length === 0 && props.suggestions.length > 0 && (
                    <div className="suggestions">
                      {props.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          className="tablet-chip"
                          onClick={() => say(suggestion)}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                  {exchanges.map((exchange) => (
                    <ExchangeView key={exchange.id} exchange={exchange} />
                  ))}
                </div>
                {!atEnd && (
                  <button className="button jump-to-end" onClick={jumpToEnd}>
                    <ArrowDown /> Aller à la fin
                  </button>
                )}
              </div>
            </div>
            <div className="logs">
              <ActivityLine steps={exchanges.at(-1)?.steps ?? []} status={STATUS_LABEL[state]} />
            </div>
            <form className="composer" onSubmit={submit}>
              <input
                aria-label="Votre message"
                placeholder="Écrivez à Ayko"
                autoComplete="off"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  props.onTyping();
                }}
              />
              {busy ? (
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Annuler la requête"
                  onClick={props.onCancel}
                >
                  <X />
                </button>
              ) : (
                <button
                  type="submit"
                  className="icon-button icon-button-primary"
                  aria-label="Envoyer"
                  disabled={!text.trim()}
                >
                  <Send />
                </button>
              )}
            </form>
          </div>
        </BlockActions.Provider>
        {props.confirm && (
          <ConfirmOverlay confirm={props.confirm} onAnswer={props.onAnswerConfirm} />
        )}
      </div>
    </div>
  );
}
