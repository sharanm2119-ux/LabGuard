import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { LogOut, ShieldCheck, Volume2, RotateCw, Footprints, CheckCircle2, Cpu, User } from 'lucide-react';
import { useLive, useTick, bySeverity } from '../lib/live.js';
import { api, setUser } from '../lib/api.js';
import { alarm, tick, unlock, soundReady, vibrate } from '../lib/sound.js';
import { ISSUE_UI } from '../lib/issues.js';
import { clock, ago, where } from '../lib/format.js';
import { BrandMark, ConnectionDot } from '../components/bits.jsx';

export default function Safety() {
  const nav = useNavigate();
  const [sound, setSound] = useState(soundReady());
  useTick();
  const live = useLive({
    onEvent: (kind, inc) => {
      if (!inc || inc.category !== 'safety') return;
      if (kind === 'new') { alarm(3); vibrate([400, 150, 400, 150, 400]); }
      else tick();
    },
  });

  const alerts = useMemo(() => live.incidents.filter(i => i.category === 'safety').sort(bySeverity), [live.incidents]);
  const [top, ...rest] = alerts;

  return (
    <div className={clsx('min-h-dvh transition-colors duration-500', top ? (ISSUE_UI[top.type].tone === 'plum' ? 'bg-plum' : 'bg-fire') : 'bg-mist')}>
      <header className={clsx('px-5 py-4', top ? 'text-white' : 'bg-slate text-white')}>
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <div className="flex items-center gap-2.5"><BrandMark size={28} /><span className="font-display text-[20px] font-bold">Safety officer</span></div>
          <div className="flex items-center gap-4">
            <ConnectionDot connected={live.connected} onDark />
            <button onClick={() => { setUser(null); nav('/'); }} aria-label="Sign out" className="text-white/75 hover:text-white"><LogOut size={20} /></button>
          </div>
        </div>
      </header>

      {!sound && (
        <button onClick={() => { unlock(); setTimeout(() => { setSound(soundReady()); tick(); }, 50); }}
          className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-lg items-center justify-center gap-2 rounded-xl bg-saffron px-4 py-3 font-bold text-slate">
          <Volume2 size={20} /> Tap to turn on the alarm sound
        </button>
      )}

      <main className="mx-auto max-w-lg px-4 pt-4 pb-10">
        {!top ? <Calm ready={live.ready} /> : <Placard inc={top} />}
        {rest.length > 0 && (
          <section className="mt-6">
            <h2 className="font-display text-[20px] font-bold text-white">{rest.length} more open {rest.length === 1 ? 'emergency' : 'emergencies'}</h2>
            <ul className="mt-2 space-y-2">
              {rest.map(i => (
                <li key={i.id} className="rounded-xl bg-white/15 px-4 py-3 text-white">
                  <div className="font-bold">{i.typeLabel} in {i.lab.name}</div>
                  <div className="text-[14px] text-white/80">{where(i.lab)}, {ago(i.createdAt)}</div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function Calm({ ready }) {
  return (
    <div className="flex flex-col items-center px-4 pt-16 text-center">
      <span className="grid size-24 place-items-center rounded-full bg-teal-soft text-teal"><ShieldCheck size={52} strokeWidth={1.8} /></span>
      <h1 className="mt-6 font-display text-[36px] leading-tight font-bold text-teal-deep">{ready ? 'No emergencies right now' : 'Connecting'}</h1>
      <p className="mt-3 max-w-[34ch] text-[17px] text-muted">
        If a sensor detects smoke or an instructor reports a fire, gas, electrical or medical emergency, this screen turns red with the location and your steps.
      </p>
    </div>
  );
}

function Placard({ inc }) {
  const ui = ISSUE_UI[inc.type];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const update = async (status, note) => {
    setBusy(true); setError(null);
    try { await api(`/incidents/${inc.id}`, { method: 'PATCH', body: { status, note } }); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const onTheWay = inc.events.some(e => e.note === 'Safety officer on the way');

  return (
    <article className="text-white" role="alert">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/20"><ui.icon size={36} strokeWidth={2.2} /></span>
        <h1 className="font-display text-[44px] leading-[0.95] font-bold">{inc.typeLabel}</h1>
      </div>

      <div className="mt-5 rounded-2xl bg-white p-4 text-ink">
        <div className="font-display text-[30px] leading-none font-bold">{inc.lab.name}</div>
        <div className="mt-1.5 text-[17px]">{where(inc.lab)}</div>
        <div className="mt-3 flex items-center gap-2 text-[15px] text-muted">
          {inc.source === 'sensor' ? <><Cpu size={16} /> Smoke sensor, {clock(inc.createdAt)}</> : <><User size={16} /> {inc.raisedBy || 'Instructor'}, {clock(inc.createdAt)}</>}
          <span>({ago(inc.createdAt)})</span>
        </div>
      </div>

      <h2 className="mt-6 font-display text-[24px] font-bold">Your steps</h2>
      <ol className="mt-2 space-y-2.5">
        {inc.steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3 rounded-xl bg-white/15 px-4 py-3">
            <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-[19px] font-bold text-fire-deep">{i + 1}</span>
            <span className="pt-0.5 text-[19px] leading-snug font-bold">{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[15px] text-white/85">The lab instructor's phone shows them the precautions to take in the lab: {inc.instructorSteps[0].toLowerCase()}, and more.</p>

      <div className="mt-7 space-y-3">
        {!onTheWay && inc.status !== 'resolved' && (
          <button disabled={busy} onClick={() => update('acknowledged', 'Safety officer on the way')}
            className="flex h-16 w-full items-center justify-center gap-2.5 rounded-2xl bg-white font-display text-[24px] font-bold text-fire-deep">
            {busy ? <RotateCw className="animate-spin" /> : <Footprints />} I am on my way
          </button>
        )}
        {onTheWay && (
          <>
            <p className="rounded-xl bg-white/15 px-4 py-3 text-center text-[16px]">The admin dashboard shows you are on your way.</p>
            <button disabled={busy} onClick={() => update('resolved')}
              className="flex h-16 w-full items-center justify-center gap-2.5 rounded-2xl bg-white font-display text-[24px] font-bold text-teal-deep">
              {busy ? <RotateCw className="animate-spin" /> : <CheckCircle2 />} Mark as safe and resolved
            </button>
          </>
        )}
        {error && <p className="rounded-xl bg-white px-4 py-3 text-fire-ink">{error}</p>}
      </div>
    </article>
  );
}
