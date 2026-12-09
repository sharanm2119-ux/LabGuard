import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Repeat2, Cpu, Activity } from 'lucide-react';
import { useLive } from '../lib/live.js';
import { api } from '../lib/api.js';
import { ISSUE_UI, TONE } from '../lib/issues.js';
import { clock, dateShort, duration } from '../lib/format.js';
import { AdminRail } from '../components/AdminRail.jsx';
import { SeverityTag } from '../components/bits.jsx';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'it', label: 'IT faults' },
  { key: 'safety', label: 'Emergencies' },
];
const STATUS_LABEL = { raised: 'Raised', acknowledged: 'Acknowledged', in_progress: 'In progress', resolved: 'Resolved' };

export default function Log() {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('all');
  const live = useLive({ onEvent: () => load() });
  const load = () => api('/incidents').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => rows.filter(r =>
    filter === 'all' ? true : filter === 'open' ? r.status !== 'resolved' : r.category === filter), [rows, filter]);

  const flagged = useMemo(() => {
    const m = new Map();
    for (const r of rows) if (r.repeatFlag && r.system) m.set(r.system.id, r);
    return [...m.values()];
  }, [rows]);

  const st = live.stats;

  return (
    <div className="flex h-dvh overflow-hidden">
      <AdminRail connected={live.connected} openCount={live.incidents.length} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <header className="border-b border-line bg-paper px-8 py-5">
          <h1 className="font-display text-[34px] leading-none font-bold">Incident log</h1>
          <p className="mt-1.5 text-[15px] text-muted">
            Every alert, newest first.{st?.avgAckSeconds != null && ` Over the last 30 days the admin responded in ${duration(st.avgAckSeconds)} on average, across ${st.total30} alerts.`}
          </p>
        </header>

        <div className="space-y-6 p-6">
          {flagged.map(r => (
            <div key={r.system.id} className="flex items-center gap-4 rounded-2xl border border-saffron/60 bg-saffron-soft px-5 py-4">
              <Repeat2 className="shrink-0 text-saffron-ink" size={26} />
              <p className="text-[17px] text-saffron-ink">
                <b>{r.system.label} in {r.lab.name}</b> has had {r.repeatCount} faults in 30 days. Replace or service it instead of fixing it again.
              </p>
            </div>
          ))}

          <div className="flex gap-2" role="tablist" aria-label="Filter incidents">
            {FILTERS.map(f => (
              <button key={f.key} role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
                className={clsx('rounded-full px-4 py-1.5 text-[15px] font-bold transition-colors',
                  filter === f.key ? 'bg-slate text-white' : 'bg-paper text-muted hover:text-ink')}>
                {f.label}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-paper">
            <table className="w-full text-left text-[15px]">
              <thead className="bg-mist text-[13px] text-muted">
                <tr>
                  <th className="px-5 py-3 font-bold">Raised</th>
                  <th className="px-3 py-3 font-bold">Problem</th>
                  <th className="px-3 py-3 font-bold">Where</th>
                  <th className="px-3 py-3 font-bold">Severity</th>
                  <th className="px-3 py-3 font-bold">Time to respond</th>
                  <th className="px-3 py-3 font-bold">Time to fix</th>
                  <th className="px-5 py-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(r => {
                  const ui = ISSUE_UI[r.type];
                  const fix = r.resolvedAt ? Math.round((Date.parse(r.resolvedAt) - Date.parse(r.createdAt)) / 1000) : null;
                  return (
                    <tr key={r.id} className={clsx('border-t border-line', r.repeatFlag && 'bg-saffron-soft/40')}>
                      <td className="tabular px-5 py-3 whitespace-nowrap">{dateShort(r.createdAt)}, {clock(r.createdAt)}</td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-2">
                          <span className={clsx('grid size-7 place-items-center rounded-md', TONE[ui.tone].soft, TONE[ui.tone].ink)}><ui.icon size={15} /></span>
                          {r.typeLabel}
                          {r.source === 'sensor' && <Cpu size={14} className="text-muted" aria-label="raised by sensor" />}
                          {r.source === 'agent' && <Activity size={14} className="text-muted" aria-label="detected automatically" />}
                        </span>
                      </td>
                      <td className="px-3 py-3">{r.lab.name}{r.system ? `, ${r.system.label}` : ''}</td>
                      <td className="px-3 py-3"><SeverityTag severity={r.severity} /></td>
                      <td className="tabular px-3 py-3">{duration(r.responseSeconds) ?? <span className="text-muted">{r.status === 'resolved' ? 'Not needed' : 'Waiting'}</span>}</td>
                      <td className="tabular px-3 py-3">{duration(fix) ?? <span className="text-muted">Open</span>}</td>
                      <td className="px-5 py-3">
                        <span className={clsx('rounded-full px-2.5 py-0.5 text-[13px] font-bold',
                          r.status === 'resolved' ? 'bg-teal-soft text-teal-deep' : 'bg-saffron-soft text-saffron-ink')}>
                          {STATUS_LABEL[r.status]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {shown.length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-muted">No incidents match this filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
