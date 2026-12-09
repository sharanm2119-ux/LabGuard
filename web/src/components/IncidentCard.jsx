import { useState } from 'react';
import clsx from 'clsx';
import { Radar, RotateCw, Repeat2, Cpu, User, Activity } from 'lucide-react';
import { ISSUE_UI, TONE, NEXT_ACTION } from '../lib/issues.js';
import { clock, ago, where, incidentTitle, ordinal } from '../lib/format.js';
import { api } from '../lib/api.js';
import { SeverityTag, StatusSteps, Button } from './bits.jsx';

// An alert as the admin sees it. Critical alerts carry a solid header band so they
// read first from across a room; others keep a quiet paper body with a coloured edge.
export function IncidentCard({ inc, fresh }) {
  const ui = ISSUE_UI[inc.type];
  const Icon = ui.icon;
  const tone = TONE[ui.tone];
  const critical = inc.severity === 'critical';
  const next = NEXT_ACTION[inc.status];
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const act = async (fn, key) => {
    setBusy(key); setError(null);
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(null); }
  };

  return (
    <article
      className={clsx(
        'overflow-hidden rounded-2xl border bg-paper',
        critical ? 'border-fire/50' : 'border-line',
        fresh && 'animate-arrive',
      )}
      style={fresh ? { '--halo': critical ? 'rgb(217 72 74 / .55)' : 'rgb(232 163 61 / .55)' } : undefined}
    >
      {critical && (
        <div className={clsx('flex items-center gap-3 px-5 py-2.5 text-white', ui.tone === 'plum' ? 'bg-plum' : 'bg-fire')}>
          <Icon size={20} strokeWidth={2.4} />
          <span className="font-display text-[19px] font-bold">{inc.typeLabel === 'Medical emergency' ? 'Medical emergency' : 'Emergency'}</span>
          <span className="ml-auto text-[14px] text-white/85">
            {inc.source === 'sensor' ? 'Raised by the smoke sensor' : 'Safety officer alerted'}
          </span>
        </div>
      )}

      <div className={clsx('flex gap-4 p-5', !critical && 'border-l-[6px]', !critical && (inc.severity === 'high' ? 'border-l-saffron' : 'border-l-peri'))}>
        {!critical && (
          <div className={clsx('grid size-12 shrink-0 place-items-center rounded-xl', tone.soft, tone.ink)}>
            <Icon size={24} strokeWidth={2.2} />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-display text-[24px] leading-tight font-bold">{incidentTitle(inc)}</h3>
            {!critical && <SeverityTag severity={inc.severity} />}
            {inc.source === 'agent' && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-soft px-2.5 py-0.5 text-[13px] font-bold text-teal-deep">
                <Activity size={14} /> Detected automatically
              </span>
            )}
            {inc.repeatFlag && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-soft px-2.5 py-0.5 text-[13px] font-bold text-saffron-ink">
                <Repeat2 size={14} /> {ordinal(inc.repeatCount)} fault on this PC in 30 days
              </span>
            )}
          </div>

          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[auto_1fr_auto_1fr]">
            <dt className="text-muted">Where</dt>
            <dd>{where(inc.lab)}</dd>
            {inc.system ? (
              <>
                <dt className="text-muted">System IP</dt>
                <dd className="num text-[17px] font-bold">{inc.system.ip}</dd>
              </>
            ) : inc.sensor ? (
              <>
                <dt className="text-muted">Source</dt>
                <dd className="inline-flex items-center gap-1.5"><Cpu size={15} /> {inc.sensor.label}</dd>
              </>
            ) : <><dt /><dd /></>}
            <dt className="text-muted">Raised</dt>
            <dd className="tabular">{clock(inc.createdAt)} <span className="text-muted">({ago(inc.createdAt)})</span></dd>
            <dt className="text-muted">By</dt>
            <dd className="inline-flex items-center gap-1.5">
              {inc.source === 'sensor' ? 'Sensor, automatically'
                : inc.source === 'agent' ? <><Activity size={15} /> PC health agent, no one had to report it</>
                : <><User size={15} /> {inc.raisedBy || 'Instructor'}</>}
            </dd>
          </dl>

          {inc.note && (inc.source === 'agent'
            ? <p className="mt-3 rounded-lg bg-mist px-3 py-2 text-[15px]">{inc.note}</p>
            : <p className="mt-3 rounded-lg bg-mist px-3 py-2 text-[15px]">“{inc.note}”</p>)}
          {inc.agent && <HeartbeatNow inc={inc} />}

          <div className={clsx('mt-4 rounded-xl px-4 py-3', critical ? 'bg-fire-soft' : 'bg-mist')}>
            <div className={clsx('text-[14px] font-bold', critical ? 'text-fire-ink' : 'text-teal-deep')}>
              {critical ? 'Safety officer\'s steps' : 'Your first steps'}
            </div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[16px]">
              {inc.steps.map(s => <li key={s}>{s}</li>)}
            </ol>
            <p className="mt-2 text-[13px] text-muted">
              {critical ? 'The lab instructor\'s phone shows the safety precautions to take in the lab.' : 'The instructor\'s phone shows what to do in the lab meanwhile.'}
            </p>
          </div>

          <div className="mt-5">
            <StatusSteps inc={inc} />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {next && (
              <Button
                variant={critical && inc.status === 'raised' ? 'danger' : 'primary'}
                disabled={!!busy}
                onClick={() => act(() => api(`/incidents/${inc.id}`, { method: 'PATCH', body: { status: next.status } }), 'status')}
              >
                {busy === 'status' && <RotateCw size={16} className="animate-spin" />}
                {next.label}
              </Button>
            )}
            {inc.system && (
              <Button variant="quiet" disabled={!!busy} onClick={() => act(() => api(`/incidents/${inc.id}/ping`, { method: 'POST' }), 'ping')}>
                {busy === 'ping' ? <RotateCw size={16} className="animate-spin" /> : <Radar size={16} />}
                Check if {inc.system.label} responds
              </Button>
            )}
            {inc.reachability && busy !== 'ping' && (
              <span className={clsx('rounded-full px-3 py-1 text-[14px] font-bold',
                inc.reachability === 'reachable' ? 'bg-teal-soft text-teal-deep' : 'bg-fire-soft text-fire-ink')}>
                {inc.reachability === 'reachable'
                  ? `${inc.system.label} responds to ping`
                  : `${inc.system.label} is not responding, fault confirmed`}
              </span>
            )}
            {error && <span className="text-[14px] text-fire-ink">{error}</span>}
          </div>
        </div>
      </div>
    </article>
  );
}

// Live heartbeat state on an automatic alert: is the PC (or the lab) still silent?
function HeartbeatNow({ inc }) {
  const a = inc.agent;
  if (inc.type === 'lab_down') {
    const back = a.total > 0 && a.online === a.total;
    return (
      <p className={clsx('mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[14px] font-bold',
        back ? 'bg-teal-soft text-teal-deep' : 'bg-fire-soft text-fire-ink')}>
        <Activity size={15} /> Heartbeats now: {a.online} of {a.total} PCs{back ? ', all back online' : ''}
      </p>
    );
  }
  const back = a.state === 'online';
  const off = a.state === 'off';
  return (
    <p className={clsx('mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[14px] font-bold',
      back ? 'bg-teal-soft text-teal-deep' : off ? 'bg-mist text-muted' : 'bg-fire-soft text-fire-ink')}>
      <Activity size={15} />
      {back ? `Heartbeat back: ${inc.system.label} is online again`
        : off ? `${inc.system.label} has since been shut down normally`
        : `No heartbeat from ${inc.system.label} since ${clock(a.lastSeen)}`}
    </p>
  );
}
