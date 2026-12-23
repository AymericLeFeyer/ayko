// Form controls, dialogs, tables and tabs in the Vibe Design look, on native elements.
// Vibe Design ships the frame and the HUD pieces; these fill the gaps of an admin console.
import { ChevronDown, X } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { cx, useDismiss } from 'vibe-design';

type ButtonVariant = 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive';
type ButtonSize = 'default' | 'sm' | 'icon';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  default: 'btn-primary',
  outline: '',
  secondary: '',
  ghost: 'btn-ghost',
  destructive: 'btn-danger',
};
const BUTTON_SIZE: Record<ButtonSize, string> = { default: '', sm: 'btn-sm', icon: 'btn-icon' };

/** `.btn` of Vibe Design; `default` is the primary action. */
export const buttonClass = (variant: ButtonVariant = 'default', size: ButtonSize = 'default') =>
  cx(
    'btn whitespace-nowrap [&_svg]:size-4 [&_svg]:shrink-0',
    BUTTON_VARIANT[variant],
    BUTTON_SIZE[size],
  );

export function Button({
  variant = 'default',
  size = 'default',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={cx(buttonClass(variant, size), className)} {...props} />;
}

type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'good' | 'warn';
const BADGE: Record<BadgeVariant, string> = {
  default: 'border-hud/50 bg-hud/10 text-hud',
  secondary: 'border-line bg-panel-2 text-text/80',
  outline: 'border-line text-muted',
  destructive: 'border-bad/50 bg-bad/10 text-bad',
  good: 'border-good/50 bg-good/10 text-good',
  warn: 'border-warn/50 bg-warn/10 text-warn',
};

/** `.chip` of Vibe Design. */
export function Badge({
  variant = 'default',
  className,
  ...props
}: ComponentProps<'span'> & { variant?: BadgeVariant }) {
  return (
    <span className={cx('chip w-fit whitespace-nowrap', BADGE[variant], className)} {...props} />
  );
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cx('h-9 w-full min-w-0 text-sm', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cx('min-h-16 w-full text-sm', className)} {...props} />;
}

/** Native select: `onValueChange` receives the value, the options are `<option>` children. */
export function Select({
  onValueChange,
  className,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <select
      className={cx('h-9 max-w-full min-w-0 cursor-pointer text-sm', className)}
      onChange={(event) => onValueChange(event.target.value)}
      {...props}
    />
  );
}

export function Checkbox({
  checked,
  onCheckedChange,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'checked' | 'onChange'> & {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onCheckedChange?.(event.target.checked)}
      className={cx('shrink-0 cursor-pointer align-middle', className)}
      {...props}
    />
  );
}

export function Switch({
  checked,
  onCheckedChange,
  className,
  disabled,
  ...props
}: Omit<ComponentProps<'button'>, 'onChange'> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition disabled:opacity-50',
        checked
          ? 'border-hud/70 bg-hud/25 shadow-[0_0_10px_color-mix(in_srgb,var(--hud)_30%,transparent)]'
          : 'border-line bg-panel-2',
        className,
      )}
      {...props}
    >
      <span
        className={cx(
          'block size-3.5 rounded-full transition',
          checked ? 'translate-x-[18px] bg-hud' : 'translate-x-[2px] bg-faint',
        )}
      />
    </button>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  const percent = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={cx('h-2 w-full overflow-hidden rounded-full bg-line-soft', className)}
    >
      <div
        className="h-full bg-hud shadow-[0_0_8px_var(--hud)] transition-[width]"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cx('animate-pulse rounded-md bg-panel-2', className)} />
);

/* Dialog: a native modal <dialog> (focus trap, Escape) holding a HUD window. */

const DialogClose = createContext<() => void>(() => {});

export function Dialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onOpenChange);
  close.current = onOpenChange;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        close.current(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close.current(false);
      }}
      className="m-auto max-h-none max-w-none overflow-visible bg-transparent p-3 text-text backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <DialogClose.Provider value={() => close.current(false)}>{children}</DialogClose.Provider>
    </dialog>
  );
}

export function DialogContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const close = useContext(DialogClose);
  return (
    <div
      className={cx(
        'hud-pop relative w-[min(32rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] space-y-4 p-5',
        className,
      )}
    >
      <span className="hud-corner top-1 right-1 border-t-[1.5px] border-r-[1.5px]" />
      <span className="hud-corner bottom-1 left-1 border-b-[1.5px] border-l-[1.5px]" />
      <button
        type="button"
        aria-label="Fermer"
        onClick={close}
        className="absolute top-4 right-4 z-10 text-faint transition hover:text-text"
      >
        <X size={16} />
      </button>
      <div className="relative space-y-4">{children}</div>
    </div>
  );
}

export const DialogHeader = ({ children }: { children: ReactNode }) => (
  <div className="space-y-1 border-b border-hud/25 pr-8 pb-3">{children}</div>
);

export const DialogTitle = ({ children }: { children: ReactNode }) => (
  <h2 className="text-lg font-semibold break-words text-text">{children}</h2>
);

export const DialogDescription = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-muted">{children}</p>
);

export const DialogFooter = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">{children}</div>
);

/* Table: compact rows, monospace headers, as in the Vibe panels. */

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="relative w-full overflow-x-auto">
      <table className={cx('w-full text-sm', className)} {...props} />
    </div>
  );
}
export const TableHeader = (props: ComponentProps<'thead'>) => <thead {...props} />;
export const TableBody = (props: ComponentProps<'tbody'>) => <tbody {...props} />;
export const TableRow = ({ className, ...props }: ComponentProps<'tr'>) => (
  <tr
    className={cx(
      'border-b border-line-soft transition-colors last:border-0 hover:bg-panel-2/60',
      className,
    )}
    {...props}
  />
);
export const TableHead = ({ className, ...props }: ComponentProps<'th'>) => (
  <th
    className={cx(
      'label h-9 border-b border-line px-2 text-left align-middle font-normal whitespace-nowrap',
      className,
    )}
    {...props}
  />
);
export const TableCell = ({ className, ...props }: ComponentProps<'td'>) => (
  <td className={cx('px-2 py-2 align-middle whitespace-nowrap', className)} {...props} />
);

/* Tabs: the same look as Vibe's Segmented, with tab roles. */

const TabsState = createContext<{ value: string; set: (value: string) => void; id: string }>({
  value: '',
  set: () => {},
  id: '',
});

export function Tabs({
  defaultValue,
  className,
  children,
}: {
  defaultValue: string;
  className?: string;
  children: ReactNode;
}) {
  const [value, set] = useState(defaultValue);
  const id = useId();
  return (
    <TabsState.Provider value={{ value, set, id }}>
      <div className={cx('flex flex-col gap-3', className)}>{children}</div>
    </TabsState.Provider>
  );
}

export const TabsList = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div
    role="tablist"
    className={cx(
      'inline-flex w-fit shrink-0 rounded-md border border-line bg-panel p-0.5',
      className,
    )}
  >
    {children}
  </div>
);

export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  const tabs = useContext(TabsState);
  const on = tabs.value === value;
  return (
    <button
      type="button"
      role="tab"
      id={`${tabs.id}-tab-${value}`}
      aria-selected={on}
      aria-controls={`${tabs.id}-panel-${value}`}
      onClick={() => tabs.set(value)}
      className={cx(
        'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] transition',
        on
          ? 'bg-hud/15 text-hud shadow-[0_0_10px_color-mix(in_srgb,var(--hud)_20%,transparent)]'
          : 'text-muted hover:text-text',
      )}
    >
      {children}
    </button>
  );
}

export function TabsContent({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  const tabs = useContext(TabsState);
  if (tabs.value !== value) return null;
  return (
    <div
      role="tabpanel"
      id={`${tabs.id}-panel-${value}`}
      aria-labelledby={`${tabs.id}-tab-${value}`}
      className={cx('space-y-6', className)}
    >
      {children}
    </div>
  );
}

/** A button that opens a short list of actions, closed by a click outside or Escape. */
export function ActionMenu(props: {
  label: string;
  disabled?: boolean;
  items: { label: string; onSelect: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const box = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  return (
    <div ref={box} className="relative inline-block text-left">
      <Button
        variant="outline"
        size="sm"
        disabled={props.disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {props.label} <ChevronDown />
      </Button>
      {open && (
        <div
          role="menu"
          className="hud-pop absolute right-0 z-40 mt-1 w-56 p-1.5"
          style={{ ['--origin' as string]: 'top right' }}
        >
          {props.items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className="relative block w-full rounded px-2.5 py-1.5 text-left text-sm text-text transition hover:bg-hud/10 hover:text-hud"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
