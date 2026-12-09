import clsx from 'clsx';
import { Activity } from 'lucide-react';
import { ago, clock } from '../lib/format.js';

const STATE = {
  online: { text: 'Online', cls: 'bg-teal-soft text-teal-deep', dot: 'bg-teal' },
  off: { text: 'Shut down normally', cls: 'bg-mist text-muted', dot: 'bg-muted' },
  missing: { text: 'Missed heartbeats', cls: 'bg-saffron-soft text-saffron-ink', dot: 'bg-saffron' },
  checking: { text: 'Checking with ping', cls: 'bg-saffron-soft text-saffron-ink', dot: 'bg-saffron' },
  down: { text: 'Not responding, alert raised', cls: 'bg-fire-soft text-fire-ink', dot: 'bg-fire' },
  grouped: { text: 'Down with its lab', cls: 'bg-fire-soft text-fire-ink', dot: 'bg-fire' },
  quiet: { text: 'Silent after lab hours', cls: 'bg-mist text-muted', dot: 'bg-muted' },
};

// PC health agents: each lab PC sends a heartbeat; this shows who is reporting in.
export function AgentPanel({ agents, labs }) {
  const real = agents.filter(a => !a.virtual);
  const sim = agents.filter(a => a.virtual);
  const online = agents.filter(a => a.state === 'online').length;
  const labName = id => labs.find(l => l.id === id)?.name || `Lab ${id}`;
  const simLabs = [...new Set(sim.map(a => a.labId))];

  return (
    <section aria-labelledby="agents-title" className="rounded-2xl border border-line bg-paper p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="agents-title" className="flex items-center gap-2 font-display text-[22px] font-bold"><Activity size={20} /> PC health agents</h2>
          <p className="text-[13px] text-muted">Alert after 3 missed heartbeats and a failed ping. Normal shutdowns never alert.</p>
        </div>
        <div className="text-right">
          <div className="num text-[44px] leading-none font-bold">{online}<span className="text-[22px] text-muted">/{agents.length}</span></div>
          <div className="text-[12px] text-muted">online</div>
        </div>
      </div>

      {agents.length === 0 && (
        <p className="mt-3 rounded-lg bg-mist px-3 py-2 text-[14px] text-muted">No PC is reporting yet. Start the agent on a lab PC to see it here.</p>
      )}

      {real.length > 0 && (
        <ul className="mt-3 space-y-2">
          {real.map(a => {
            const st = STATE[a.state] || STATE.online;
            return (
              <li key={a.systemId} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                <span className={clsx('size-2.5 shrink-0 rounded-full', st.dot, a.state === 'online' && 'animate-pulse')} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold">{labName(a.labId)}, {a.label} <span className="font-normal text-muted">({a.hostname})</span></div>
                  <div className="text-[12px] text-muted">
                    {a.state === 'online' ? <>Last heartbeat {ago(a.lastSeen)}</> : <>Silent since {clock(a.lastSeen)}</>}
                    {a.state === 'online' && a.stats?.cpu != null && <>, CPU {a.stats.cpu}%, memory {a.stats.mem}%</>}
                  </div>
                </div>
                <span className={clsx('shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold', st.cls)}>{st.text}</span>
              </li>
            );
          })}
        </ul>
      )}

      {simLabs.map(id => {
        const mine = sim.filter(a => a.labId === id);
        const up = mine.filter(a => a.state === 'online').length;
        return (
          <div key={id} className={clsx('mt-2 flex items-center gap-3 rounded-xl px-3 py-2 text-[14px]', up === mine.length ? 'bg-mist' : 'bg-fire-soft text-fire-ink')}>
            <span className="font-bold">{labName(id)}</span>
            <span>{up} of {mine.length} PCs online</span>
            <span className="ml-auto text-[12px] text-muted">simulated for the demo</span>
          </div>
        );
      })}
    </section>
  );
}
