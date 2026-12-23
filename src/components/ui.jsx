// Small UI kit. Everything is plain React + Tailwind classes, icons from lucide-react.
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Info, Loader2, Lock, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { cn } from '../lib/utils.js'

// ---------------------------------------------------------------- Button
const BUTTON = {
  primary: 'bg-accent text-accent-ink hover:brightness-110 font-semibold',
  outline: 'border border-line-strong text-ink hover:bg-raised',
  ghost: 'text-muted hover:text-ink hover:bg-raised',
  danger: 'border border-danger/50 text-danger hover:bg-danger/10',
}
export function Button({ variant = 'primary', size = 'md', icon: Icon, loading, className, children, ...rest }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg transition select-none disabled:opacity-50 disabled:pointer-events-none',
        size === 'sm' ? 'h-8 px-3 text-sm' : 'h-10 px-4 text-sm',
        BUTTON[variant], className,
      )}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon && <Icon size={16} strokeWidth={2} />}
      {children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className, ...rest }) {
  return (
    <button {...rest} aria-label={label} title={label}
      className={cn('grid size-9 place-items-center rounded-lg text-muted hover:text-ink hover:bg-raised transition', className)}>
      <Icon size={18} />
    </button>
  )
}

// ---------------------------------------------------------------- layout bits
export function Card({ className, children, ...rest }) {
  return <section {...rest} className={cn('rounded-xl border border-line bg-surface', className)} style={{ boxShadow: 'var(--shadow)' }}>{children}</section>
}

export function PageHeader({ title, intro, actions }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold leading-tight">{title}</h1>
        {intro && <p className="mt-1 text-muted">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-line-strong px-6 py-14 text-center">
      {Icon && <Icon size={28} className="mb-3 text-faint" />}
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center gap-2 py-10 text-muted" role="status">
      <Loader2 size={18} className="animate-spin" /> {label}
    </div>
  )
}

export function Badge({ tone = 'neutral', children, className }) {
  const tones = {
    neutral: 'bg-raised text-muted',
    ok: 'bg-ok/15 text-ok',
    warn: 'bg-transparent text-accent-text ring-1 ring-inset ring-accent/40',
    danger: 'bg-danger/15 text-danger',
    lagoon: 'bg-raised text-ink',
  }
  return <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>
}

export function Stat({ label, value, icon: Icon, hint }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-muted">
        <span className="text-sm">{label}</span>
        {Icon && <Icon size={16} />}
      </div>
      <div className="font-display mt-1 text-3xl font-semibold">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-faint">{hint}</div>}
    </Card>
  )
}

// ---------------------------------------------------------------- form fields
const inputClass = 'h-10 w-full rounded-lg border border-line-strong bg-raised px-3 text-sm text-ink placeholder:text-faint focus:border-accent focus:outline-none'

export function Field({ label, hint, error, children }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {typeof children === 'function' ? children(id) : children}
      {hint && !error && <p className="text-xs text-faint">{hint}</p>}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}
export const Input = (props) => <input {...props} className={cn(inputClass, props.className)} />

/** Input with a small icon on the left. The icon lights up in the accent colour while the field has focus. */
export function IconInput({ icon: Icon, className, ...props }) {
  return (
    <div className="relative">
      <input {...props} className={cn(inputClass, 'peer pl-9', className)} />
      <Icon size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint transition-colors peer-focus:text-accent-text" />
    </div>
  )
}

/** Password field: lock icon, show / hide eye button, and a Caps Lock warning. */
export function PasswordInput({ className, onKeyUp, onBlur, ...props }) {
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  return (
    <div>
      <div className="relative">
        <input
          {...props}
          type={show ? 'text' : 'password'}
          onKeyUp={(e) => { setCaps(e.getModifierState?.('CapsLock') ?? false); onKeyUp?.(e) }}
          onBlur={(e) => { setCaps(false); onBlur?.(e) }}
          className={cn(inputClass, 'peer pl-9 pr-11', className)}
        />
        <Lock size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint transition-colors peer-focus:text-accent-text" />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted transition hover:bg-panel hover:text-ink"
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {caps && (
        <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs text-accent-text">
          <AlertTriangle size={13} aria-hidden="true" /> Caps Lock is on
        </p>
      )}
    </div>
  )
}

export const Select = ({ children, ...props }) => <select {...props} className={cn(inputClass, 'pr-8', props.className)}>{children}</select>
export const Textarea = (props) => <textarea {...props} className={cn(inputClass, 'h-auto min-h-24 py-2', props.className)} />

/** On / off switch. Give it an id and put a <label htmlFor> next to it. */
export function Switch({ checked, onChange, className, ...rest }) {
  return (
    <button {...rest} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-10 shrink-0 rounded-full border transition disabled:opacity-50', checked ? 'border-accent bg-accent' : 'border-line-strong bg-raised', className)}>
      <span className={cn('absolute left-0.5 top-1/2 size-4 -translate-y-1/2 rounded-full transition-transform', checked ? 'translate-x-[1.125rem] bg-accent-ink' : 'bg-muted')} />
    </button>
  )
}

/** A row of toggle chips. value = array of ids. */
export function ChipPicker({ options, value, onChange, max }) {
  const toggle = (id) => {
    if (value.includes(id)) onChange(value.filter((v) => v !== id))
    else if (!max || value.length < max) onChange([...value, id])
  }
  return (
    <div className="flex max-h-44 flex-wrap gap-1.5 overflow-auto rounded-lg border border-line bg-raised p-2">
      {options.map((o) => (
        <button type="button" key={o.id} onClick={() => toggle(o.id)} aria-pressed={value.includes(o.id)}
          className={cn('rounded-md border px-2 py-1 text-xs transition',
            value.includes(o.id) ? 'border-ink bg-raised text-ink' : 'border-line text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- modal
export function Modal({ open, onClose, title, children, footer, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    ref.current?.querySelector('input, select, textarea, button')?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={cn('max-h-[90vh] w-full overflow-auto rounded-2xl border border-line-strong bg-surface', wide ? 'max-w-2xl' : 'max-w-md')}
        style={{ boxShadow: 'var(--shadow)' }}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="space-y-4 p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- toasts
const ToastContext = createContext(null)
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((tone, message) => {
    const id = crypto.randomUUID()
    setItems((list) => [...list, { id, tone, message }])
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 3500)
  }, [])
  const api = useMemo(() => ({
    success: (m) => push('ok', m), error: (m) => push('danger', m), info: (m) => push('info', m),
  }), [push])
  const icons = { ok: CheckCircle2, danger: AlertTriangle, info: Info }
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="no-print fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {items.map((t) => {
          const Icon = icons[t.tone]
          return (
            <div key={t.id} className="flex items-start gap-3 rounded-xl border border-line-strong bg-surface p-3 text-sm" style={{ boxShadow: 'var(--shadow)' }}>
              <Icon size={18} className={cn('mt-0.5 shrink-0', t.tone === 'ok' && 'text-ok', t.tone === 'danger' && 'text-danger', t.tone === 'info' && 'text-lagoon')} />
              <span>{t.message}</span>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
export const useToast = () => useContext(ToastContext)

// ---------------------------------------------------------------- confirm helper
export function useConfirm() {
  const [state, setState] = useState(null)
  const ask = useCallback((options) => new Promise((resolve) => setState({ ...options, resolve })), [])
  const close = (result) => { state?.resolve(result); setState(null) }
  const dialog = (
    <Modal open={Boolean(state)} onClose={() => close(false)} title={state?.title ?? ''}
      footer={<>
        <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
        <Button variant={state?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{state?.confirmLabel ?? 'Confirm'}</Button>
      </>}>
      <p className="text-muted">{state?.message}</p>
    </Modal>
  )
  return [ask, dialog]
}
