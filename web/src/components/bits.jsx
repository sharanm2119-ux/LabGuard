import clsx from 'clsx';
import { Check } from 'lucide-react';
import { STATUS_STEPS, SEVERITY_UI, TONE } from '../lib/issues.js';
import { clock } from '../lib/format.js';

export function BrandMark({ size = 36, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="9" fill="#F2C14E" />
      <path d="M17.5 5 8 18h7l-1.5 9L24 14h-7l.5-9z" fill="#2B2E2D" />
    </svg>
  );
}

export function Brand({ light = false, sub }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className="leading-none">
        <div className={clsx('font-display text-[26px] font-bold', light ? 'text-white' : 'text-slate')}>LabGuard</div>
        {sub && <div className={clsx('mt-1 text-[13px]', light ? 'text-white/60' : 'text-muted')}>{sub}</div>}
      </div>
    </div>
  );
}

export function SeverityTag({ severity, className }) {
  const s = SEVERITY_UI[severity];
  const t = TONE[s.tone];
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-bold', t.soft, t.ink, className)}>
      <span className={clsx('size-2 rounded-full', t.solid)} />
      {s.label}
    </span>
  );
}

// The status flow is a real sequence, so it is drawn as one: four stops on a line.
export function StatusSteps({ inc, compact = false, onDark = false }) {
  const reached = STATUS_STEPS.findIndex(s => s.key === inc.status);
  return (
    <ol className="flex items-start" aria-label={`Status: ${STATUS_STEPS[reached].label}`}>
      {STATUS_STEPS.map((s, i) => {
        const done = i <= reached;
        const current = i === reached;
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-start">
            {i > 0 && (
              <span
                className={clsx('absolute top-[11px] right-[calc(100%-12px)] h-[2px] w-[calc(100%-24px)]',
                  i <= reached ? (onDark ? 'bg-white' : 'bg-teal') : (onDark ? 'bg-white/30' : 'bg-line'))}
                aria-hidden="true"
              />
            )}
            <span
              className={clsx('relative z-10 grid size-6 place-items-center rounded-full border-2 transition-colors',
                done
                  ? onDark ? 'border-white bg-white text-fire-deep' : 'border-teal bg-teal text-white'
                  : onDark ? 'border-white/40 bg-transparent' : 'border-line bg-paper',
                current && !onDark && inc.status !== 'resolved' && 'ring-4 ring-teal/20')}
            >
              {done && <Check size={14} strokeWidth={3} />}
            </span>
            <span className={clsx('mt-1.5 pr-2 text-[13px] leading-tight', done ? 'font-bold' : '',
              onDark ? (done ? 'text-white' : 'text-white/60') : done ? 'text-ink' : 'text-muted')}>
              {s.label}
            </span>
            {!compact && inc[s.at] && (
              <span className={clsx('tabular text-[12px]', onDark ? 'text-white/70' : 'text-muted')}>{clock(inc[s.at])}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function Button({ variant = 'primary', className, ...p }) {
  return (
    <button
      {...p}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-bold transition-colors disabled:opacity-50',
        variant === 'primary' && 'bg-teal text-white hover:bg-teal-deep',
        variant === 'quiet' && 'border border-line bg-paper text-ink hover:bg-mist',
        variant === 'ghost' && 'text-muted hover:text-ink',
        variant === 'danger' && 'bg-fire text-white hover:bg-fire-deep',
        className,
      )}
    />
  );
}

export function ConnectionDot({ connected, onDark }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 text-[13px]', onDark ? 'text-white/70' : 'text-muted')}>
      <span className={clsx('size-2.5 rounded-full', connected ? 'bg-teal' : 'bg-saffron')} />
      {connected ? 'Live' : 'Reconnecting'}
    </span>
  );
}
