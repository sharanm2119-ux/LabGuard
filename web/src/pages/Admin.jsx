import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useLive, useTick, bySeverity } from '../lib/live.js';
import { api } from '../lib/api.js';
import { chime, alarm, tick } from '../lib/sound.js';
import { duration, where } from '../lib/format.js';
import { ISSUE_UI } from '../lib/issues.js';
import { AdminRail } from '../components/AdminRail.jsx';
import { IncidentCard } from '../components/IncidentCard.jsx';
import { CampusPlan } from '../components/CampusPlan.jsx';
import { SensorPanel } from '../components/SensorPanel.jsx';
import { AgentPanel } from '../components/AgentPanel.jsx';

export default function Admin() {
  const [fresh, setFresh] = useState(new Set());
  const [flash, setFlash] = useState(null);
  const flashKey = useRef(0);
  useTick();

  const live = useLive({
    onEvent: (kind, inc) => {
      if (kind === 'new') {
        setFresh(s => new Set(s).add(inc.id));
        setTimeout(() => setFresh(s => { const n = new Set(s); n.delete(inc.id); return n; }), 4000);
        if (inc.severity === 'critical') { alarm(2); flashKey.current += 1; setFlash({ inc, key: flashKey.current }); }
        else chime();
      } else if (kind === 'updated') tick();
    },
  });

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(f => (f?.key === flash.key ? null : f)), 2800);
    return () => clearTimeout(t);
  }, [flash]);

  // Presenter shortcut: S simulates the smoke sensor.
  useEffect(() => {
    const k = e => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 's' || e.key === 'S') api('/demo/simulate-sensor', { method: 'POST' });
      if (e.key === 'l' || e.key === 'L') document.getElementById('fleet-control')?.click();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const incidents = useMemo(() => [...live.incidents].sort(bySeverity), [live.incidents]);
  const st = live.stats;
  const now = new Date();

  return (
    <div className="flex h-dvh overflow-hidden">
      <AdminRail connected={live.connected} openCount={incidents.length} fleet={live.fleet} />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-end gap-x-10 gap-y-3 border-b border-line bg-paper px-8 py-5">
          <div>
            <h1 className="font-display text-[34px] leading-none font-bold">Live alerts</h1>
            <p className="mt-1.5 text-[15px] text-muted">
              {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          {st && (
            <dl className="ml-auto flex gap-8">
              <Stat label="Open now" value={st.open} tone={st.open ? 'text-saffron-ink' : 'text-ink'} />
              <Stat label="Critical" value={st.critical} tone={st.critical ? 'text-fire' : 'text-ink'} />
              <Stat label="Resolved today" value={st.resolvedToday} />
              <Stat label="Avg. time to respond, 30 days" value={duration(st.avgAckSeconds) ?? 'n/a'} />
            </dl>
          )}
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 xl:grid-cols-[minmax(0,1fr)_480px] xl:overflow-hidden">
          <section aria-label="Open alerts" className="min-h-0 space-y-4 xl:overflow-y-auto xl:pr-1">
            {live.error && <p className="rounded-xl bg-saffron-soft px-4 py-3 text-saffron-ink">{live.error}</p>}
            {live.ready && incidents.length === 0 && <AllClear />}
            {incidents.map(inc => <IncidentCard key={inc.id} inc={inc} fresh={fresh.has(inc.id)} />)}
          </section>

          <div className="min-h-0 space-y-6 xl:overflow-y-auto">
            <CampusPlan labs={live.labs} />
            <AgentPanel agents={live.agents} labs={live.labs} />
            <SensorPanel sensor={live.sensor} />
          </div>
        </div>
      </main>

      {flash && <CriticalFlash key={flash.key} inc={flash.inc} />}
    </div>
  );
}

function Stat({ label, value, tone = 'text-ink' }) {
  return (
    <div>
      <dt className="max-w-[16ch] text-[13px] leading-tight text-muted">{label}</dt>
      <dd className={`tabular mt-1 font-display text-[32px] leading-none font-bold ${tone}`}>{value}</dd>
    </div>
  );
}

function AllClear() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-teal/50 bg-teal-soft/50 px-8 py-16 text-center">
      <CheckCircle2 size={48} className="text-teal" strokeWidth={1.8} />
      <h2 className="mt-4 font-display text-[30px] font-bold text-teal-deep">All labs are running normally</h2>
      <p className="mt-2 max-w-[44ch] text-[16px] text-muted">
        When a PC stops responding, a sensor detects smoke or an instructor reports a problem, the alert appears here at once, with the lab, the system and the first steps.
      </p>
    </div>
  );
}

// Full-screen flash for a critical alert, so it is impossible to miss from across the room.
function CriticalFlash({ inc }) {
  const Icon = ISSUE_UI[inc.type].icon;
  const plum = ISSUE_UI[inc.type].tone === 'plum';
  return (
    <div className={`animate-flash pointer-events-none fixed inset-0 z-50 grid place-items-center ${plum ? 'bg-plum/90' : 'bg-fire/90'}`} role="alert">
      <div className="text-center text-white">
        <Icon size={84} strokeWidth={2} className="mx-auto" />
        <div className="mt-4 font-display text-[88px] leading-none font-bold">{inc.typeLabel} in {inc.lab.name}</div>
        <div className="mt-4 text-[28px] text-white/90">{where(inc.lab)}</div>
        <div className="mt-2 text-[22px] text-white/80">
          {inc.source === 'sensor' ? 'Detected by the smoke sensor. Safety officer and lab instructor alerted.' : 'Reported by the instructor. Safety officer alerted.'}
        </div>
      </div>
    </div>
  );
}
