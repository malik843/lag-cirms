import type {
  ButtonHTMLAttributes,
  ReactNode,
} from 'react'
import { AlertTriangle, Check, User } from 'lucide-react'
import type { CaseStatus, Division } from '../types'
import { CASE_STATUS_LABELS, getInitials } from '../utils/format'

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  icon,
}: {
  eyebrow: string
  title: string
  subtitle: string
  icon: ReactNode
}) {
  return (
    <header className="mb-6">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
        <span aria-hidden="true" className="shrink-0">
          {icon}
        </span>
        {eyebrow}
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
        {title}
      </h1>
      <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted">{subtitle}</p>
    </header>
  )
}

export function Card({
  children,
  className = '',
  as: Element = 'section',
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article' | 'aside'
}) {
  return (
    <Element
      className={`rounded-card border border-line bg-surface shadow-card ${className}`}
    >
      {children}
    </Element>
  )
}

type ButtonVariant = 'primary' | 'secondary' | 'quiet'

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border border-primary bg-primary text-white hover:bg-primary-dark disabled:hover:bg-primary',
  secondary:
    'border border-line-strong bg-surface text-ink hover:bg-canvas disabled:hover:bg-surface',
  quiet:
    'border border-transparent bg-primary-soft text-primary hover:bg-primary-tint disabled:hover:bg-primary-soft',
}

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  children: ReactNode
}) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Avatar({
  firstName,
  lastName,
  size = 'md',
}: {
  firstName: string
  lastName: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-16 w-16 text-xl'
        : 'h-12 w-12 text-sm'
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border border-primary-tint bg-primary-soft font-semibold text-primary-deep ${sizeClass}`}
    >
      {getInitials(firstName, lastName)}
    </span>
  )
}

export function PersonStatusBadge({
  linkedCaseCount,
}: {
  linkedCaseCount: number
}) {
  if (linkedCaseCount > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-warning-text/20 bg-warning-bg px-2.5 py-1 text-xs font-semibold text-warning-text">
        <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
        Suspect
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
      <User aria-hidden="true" className="h-3.5 w-3.5" />
      Civilian
    </span>
  )
}

export function DivisionBadge({ division }: { division: Division | string }) {
  return (
    <span className="inline-flex items-center rounded-control border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-muted">
      {division}
    </span>
  )
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  return (
    <span className="inline-flex items-center rounded-control border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium text-muted">
      {CASE_STATUS_LABELS[status]}
    </span>
  )
}

export function HandoverStatusBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-control border border-success-text/20 bg-success-bg px-2.5 py-1 text-xs font-semibold text-success-text">
      <Check aria-hidden="true" className="h-3.5 w-3.5" />
      Submitted
    </span>
  )
}

export function InfoBar({
  children,
  icon,
}: {
  children: ReactNode
  icon: ReactNode
}) {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-card border border-primary-tint bg-primary-soft/70 px-4 py-3 text-sm text-slate-700"
    >
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-primary">
        {icon}
      </span>
      <span className="leading-6">{children}</span>
    </div>
  )
}

export function Footnote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 border-t border-line pt-4 text-xs leading-5 text-muted">
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line-strong text-[10px] font-bold text-subtle"
      >
        i
      </span>
      <span>{children}</span>
    </p>
  )
}
