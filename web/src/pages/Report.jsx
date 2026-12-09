import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { LogOut, Send, RotateCw, CheckCircle2, MessageSquarePlus, Repeat2, Cpu, User, Activity } from 'lucide-react';
import { useLive, useTick } from '../lib/live.js';
import { api, getUser, setUser } from '../lib/api.js';
import { tick, vibrate, alarm, unlock } from '../lib/sound.js';
import { ISSUE_UI, IT_TYPES, SAFETY_TYPES, TONE } from '../lib/issues.js';
import { ago, where } from '../lib/format.js';
import { BrandMark, StatusSteps, ConnectionDot } from '../components/bits.jsx';

const STATUS_WORDS = { acknowledged: 'acknowledged your alert', in_progress: 'started work on your alert', resolved: 'resolved your alert' };

export default function Report() {
  const nav = useNavigate();
  const user = getUser();
  const [mine, setMine] = useState(() => new Map()); // alerts sent or updated while this screen is open
  const [toast, setToast] = useState(null);
  const [emergency, setEmergency] = useState(null); // an emergency in this lab, shown full screen with the precautions
  useTick();

  // Phones only play sound after a tap, so the first tap anywhere turns the alarm on.
  useEffect(() => {
    const on = () => unlock();
    window.addEventListener('pointerdown', on, { once: true });
    return () => window.removeEventListener('pointerdown', on);
  }, []);

  const live = useLive({
    onEvent: (kind, inc) => {
      if (!inc || inc.lab.id !== user.lab_id) return;
      setMine(m => new Map(m).set(inc.id, inc));
      if (kind === 'new' && inc.category === 'safety') {
        setEmergency(inc); alarm(3); vibrate([400, 150, 400, 150, 400]);
      }
      if (kind === 'new' && inc.source === 'agent') {
        tick(); vibrate([200, 100, 200]);
        setToast({ text: inc.system ? `${inc.system.label} stopped responding` : `${inc.typeLabel} in ${inc.lab.name}`, sub: 'Detected automatically. The admin has been alerted.', id: Date.now() });
      }
      if (inc.status === 'resolved') setEmergency(e => (e?.id === inc.id ? null : e));
      const last = inc.events?.at(-1)?.note || '';
      if (kind === 'updated' && inc.status === 'resolved' && /closed automatically/.test(last)) {
        tick(); vibrate(80);
        setToast({ text: inc.system ? `${inc.system.label} is back online` : `${inc.lab.name} is back online`, sub: 'The alert closed by itself.', id: Date.now() });
      } else if (kind === 'updated' && inc.status === 'resolved' && /^Not a problem/.test(last)) {
        setToast({ text: 'Alert closed', sub: `${inc.typeLabel}${inc.system ? `, ${inc.system.label}` : ''}`, id: Date.now() });
      } else if (kind === 'updated' && STATUS_WORDS[inc.status]) {
        tick(); vibrate(80);
        const who = inc.status === 'acknowledged' && inc.category === 'safety' ? 'Safety team' : 'Network admin';
        setToast({ text: `${who} ${STATUS_WORDS[inc.status]}`, sub: `${inc.typeLabel}${inc.system ? `, ${inc.system.label}` : ''}`, id: Date.now() });
      }
    },
  });

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4500); return () => clearTimeout(t); }, [toast]);

  const lab = live.labs.find(l => l.id === user.lab_id);
  const [systemId, setSystemId] = useState(null);
  const [type, setType] = useState(null);
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const rule = type ? live.issueTypes[type] : null;
  const isSafety = type && SAFETY_TYPES.includes(type);
  const ready = type && (!rule?.needsSystem || systemId);
  const sendLabel = !type ? 'Pick what is wrong'
    : !ready ? 'Now pick the system'
    : isSafety ? 'Send to safety officer and admin' : 'Send to network admin';

  const send = async () => {
    setBusy(true); setError(null);
    try {
      const { incident } = await api('/incidents', { method: 'POST', body: { labId: user.lab_id, systemId: isSafety && !systemId ? null : systemId, type, note: note.trim() || null } });
      setMine(m => new Map(m).set(incident.id, incident));
      vibrate(40);
      setType(null); setSystemId(null); setNote(''); setShowNote(false);
      if (!isSafety) window.scrollTo({ top: 0, behavior: 'smooth' }); // an emergency opens its own full screen
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  // My lab's alerts: open ones from the server plus ones resolved while this screen was open.
  const tracked = useMemo(() => {
    const m = new Map(mine);
    for (const i of live.incidents) if (i.lab.id === user.lab_id) m.set(i.id, i);
    return [...m.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  }, [mine, live.incidents, user.lab_id]);

  const benches = useMemo(() => {
    const g = new Map();
    for (const s of lab?.systems || []) g.set(s.bench, [...(g.get(s.bench) || []), s]);
    return [...g.entries()];
  }, [lab]);

  return (
    <div className="min-h-dvh pb-28">
      <header className="bg-slate px-5 pt-4 pb-5 text-white">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <div className="flex items-center gap-2.5"><BrandMark size={28} /><span className="font-display text-[20px] font-bold">LabGuard</span></div>
          <div className="flex items-center gap-4">
            <ConnectionDot connected={live.connected} onDark />
            <button onClick={() => { setUser(null); nav('/'); }} aria-label="Sign out" className="text-white/70 hover:text-white"><LogOut size={20} /></button>
          </div>
        </div>
        <div className="mx-auto mt-5 max-w-lg">
          <h1 className="font-display text-[40px] leading-none font-bold">{lab?.name || 'Your lab'}</h1>
          {lab && <p className="mt-1.5 text-[16px] text-white/75">{where(lab)}</p>}
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4">
        {tracked.length > 0 && (
          <section aria-label="Your alerts" className="-mt-0 pt-4">
            <h2 className="font-display text-[20px] font-bold">Your alerts</h2>
            <ul className="mt-2 space-y-3">
              {tracked.map(i => {
                const ui = ISSUE_UI[i.type];
                return (
                  <li key={i.id} className={clsx('rounded-2xl border bg-paper p-4', i.status === 'resolved' ? 'border-teal/40' : 'border-line')}>
                    <div className="flex items-center gap-3">
                      <span className={clsx('grid size-10 place-items-center rounded-xl', TONE[ui.tone].soft, TONE[ui.tone].ink)}><ui.icon size={20} /></span>
                      <div className="min-w-0">
                        <div className="font-bold leading-tight">{i.typeLabel}{i.system ? `, ${i.system.label}` : ''}</div>
                        <div className="text-[13px] text-muted">{i.source === 'sensor' ? 'Raised by the smoke sensor' : i.source === 'agent' ? 'Detected automatically' : 'Sent'} {ago(i.createdAt)}{i.system && <>, IP <span className="num text-[14px]">{i.system.ip}</span></>}</div>
                      </div>
                    </div>
                    {i.status !== 'resolved' && <DoNow inc={i} />}
                    {i.auto && i.status !== 'resolved' && <NotAProblem inc={i} />}
                    {(() => {
                      const last = i.status === 'resolved' ? i.events?.at(-1)?.note || '' : '';
                      const closed = /closed automatically/.test(last) ? 'Back online. The alert closed by itself.'
                        : /^Not a problem/.test(last) ? 'You closed it: not a problem.' : null;
                      return closed
                        ? <p className="mt-4 flex items-center gap-2 rounded-xl bg-teal-soft px-3 py-2.5 text-[15px] font-bold text-teal-deep"><CheckCircle2 size={18} /> {closed}</p>
                        : <div className="mt-4"><StatusSteps inc={i} compact /></div>;
                    })()}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section aria-labelledby="pick-issue" className="pt-6">
          <h2 id="pick-issue" className="font-display text-[24px] font-bold">What is wrong?</h2>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {IT_TYPES.map(t => <IssueButton key={t} t={t} on={type === t} onPick={setType} />)}
          </div>
          <h3 className="mt-5 text-[15px] font-bold text-fire-ink">Emergency</h3>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {SAFETY_TYPES.map(t => <IssueButton key={t} t={t} on={type === t} onPick={setType} big />)}
          </div>
        </section>

        {isSafety ? (
          <p className="mt-6 rounded-2xl bg-fire-soft px-4 py-3 text-[16px] text-fire-ink">This alert covers the whole lab. As soon as you send it, your phone shows the precautions to take, and the safety officer and admin get the location.</p>
        ) : (
        <section aria-labelledby="pick-system" className="pt-7">
          <h2 id="pick-system" className="font-display text-[24px] font-bold">Which system?</h2>
          <p className="text-[15px] text-muted">Tap the PC as it sits in the lab.</p>
          <div className="mt-3 rounded-2xl border border-line bg-paper p-3">
            <div className="mb-3 rounded-md bg-mist py-1 text-center text-[13px] text-muted">Front of the lab</div>
            <div className="space-y-2.5">
              {benches.map(([bench, systems]) => (
                <div key={bench} className="grid grid-cols-4 gap-2">
                  {systems.map(s => {
                    const on = s.id === systemId;
                    return (
                      <button key={s.id} onClick={() => setSystemId(on ? null : s.id)} aria-pressed={on}
                        className={clsx('relative h-14 rounded-xl border-2 font-display text-[18px] font-semibold tabular transition-colors',
                          on ? 'border-teal bg-teal text-white' : 'border-line bg-paper hover:border-slate/30',
                          s.open && !on && 'border-saffron bg-saffron-soft')}>
                        {s.label}
                        {s.open && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-saffron" aria-label="has an open alert" />}
                        {s.repeatFlag && !s.open && <Repeat2 size={12} className="absolute top-1.5 right-1.5 text-saffron-ink" aria-label="repeat faults" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>
        )}

        <section className="pt-5">
          {!showNote ? (
            <button onClick={() => setShowNote(true)} className="inline-flex items-center gap-2 text-[15px] font-bold text-teal-deep">
              <MessageSquarePlus size={18} /> Add a note
            </button>
          ) : (
            <label className="block">
              <span className="text-[15px] font-bold">Note for the admin</span>
              <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={280} rows={2} autoFocus
                placeholder="For example: blue screen after login"
                className="mt-1.5 w-full rounded-xl border border-line bg-paper px-3 py-2 text-[16px] focus:border-teal focus:outline-none" />
            </label>
          )}
          {error && <p className="mt-3 rounded-xl bg-fire-soft px-3 py-2 text-[15px] text-fire-ink" role="alert">{error}</p>}
        </section>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur">
        <button onClick={send} disabled={!ready || busy}
          className={clsx('mx-auto flex h-14 w-full max-w-lg items-center justify-center gap-2.5 rounded-2xl font-display text-[21px] font-bold transition-colors',
            ready ? (isSafety ? 'bg-fire text-white' : 'bg-teal text-white') : 'bg-mist-deep text-muted')}>
          {busy ? <RotateCw size={20} className="animate-spin" /> : ready ? <Send size={20} /> : null}
          {sendLabel}
        </button>
      </div>

      {emergency && <EmergencyNow inc={emergency} onClose={() => setEmergency(null)} />}

      {toast && (
        <div key={toast.id} className="animate-arrive fixed inset-x-4 top-4 z-40 mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-teal px-4 py-3 text-white shadow-lg shadow-teal-deep/20" role="status">
          <CheckCircle2 size={24} />
          <div><div className="font-bold">{toast.text}</div><div className="text-[14px] text-white/80">{toast.sub}</div></div>
        </div>
      )}
    </div>
  );
}

function IssueButton({ t, on, onPick, big }) {
  const ui = ISSUE_UI[t];
  const tone = TONE[ui.tone];
  return (
    <button onClick={() => onPick(on ? null : t)} aria-pressed={on}
      className={clsx('flex flex-col items-start gap-2 rounded-2xl border-2 p-3 text-left transition-colors',
        big ? 'min-h-[84px]' : 'min-h-[96px]',
        on ? clsx(tone.solid, tone.border, 'text-white') : clsx('bg-paper', 'border-line hover:border-slate/30'))}>
      <span className={clsx('grid size-9 place-items-center rounded-lg', on ? 'bg-white/20' : clsx(tone.soft, tone.ink))}><ui.icon size={20} /></span>
      <span className="text-[15px] leading-tight font-bold">{ui.short}</span>
    </button>
  );
}

// The precautions for the instructor, on each open alert in "Your alerts".
function DoNow({ inc }) {
  const safety = inc.category === 'safety';
  return (
    <div className={clsx('mt-3 rounded-xl px-3.5 py-3', safety ? 'bg-fire-soft' : 'bg-mist')}>
      <div className={clsx('text-[14px] font-bold', safety ? 'text-fire-ink' : 'text-teal-deep')}>{safety ? 'Do this now' : 'While you wait'}</div>
      <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[15px]">
        {inc.instructorSteps.map(s => <li key={s}>{s}</li>)}
      </ol>
    </div>
  );
}

// On an automatic alert: the instructor can close a false alarm in one tap. It is logged with their name.
function NotAProblem({ inc }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const dismiss = async () => {
    setBusy(true); setError(null);
    try { await api(`/incidents/${inc.id}`, { method: 'PATCH', body: { status: 'resolved', note: 'Not a problem: dismissed by the instructor' } }); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <div className="mt-3">
      <button onClick={dismiss} disabled={busy}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-line bg-paper text-[16px] font-bold hover:border-slate/30">
        {busy ? <RotateCw size={18} className="animate-spin" /> : <Activity size={18} />} {inc.type === 'lab_down' ? 'Not a problem, the lab was switched off' : 'Not a problem, I switched it off'}
      </button>
      {error && <p className="mt-2 text-[14px] text-fire-ink">{error}</p>}
    </div>
  );
}

// Full screen when an emergency is raised in this lab, by the sensor or by the instructor.
function EmergencyNow({ inc, onClose }) {
  const ui = ISSUE_UI[inc.type];
  return (
    <div className={clsx('fixed inset-0 z-50 overflow-y-auto px-5 pt-6 pb-8 text-white', ui.tone === 'plum' ? 'bg-plum' : 'bg-fire')} role="alertdialog" aria-labelledby="emergency-title">
      <div className="mx-auto max-w-lg">
        <div className="flex items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/20"><ui.icon size={36} strokeWidth={2.2} /></span>
          <h1 id="emergency-title" className="font-display text-[40px] leading-[0.95] font-bold">{inc.typeLabel} in your lab</h1>
        </div>
        <p className="mt-4 flex items-center gap-2 text-[16px] text-white/90">
          {inc.source === 'sensor' ? <><Cpu size={18} /> Detected by the smoke sensor.</> : <><User size={18} /> You sent this alert.</>} The safety officer and admin have been alerted.
        </p>
        <h2 className="mt-6 font-display text-[24px] font-bold">Do this now</h2>
        <ol className="mt-2 space-y-2.5">
          {inc.instructorSteps.map((s, i) => (
            <li key={s} className="flex items-start gap-3 rounded-xl bg-white/15 px-4 py-3">
              <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-[19px] font-bold text-fire-deep">{i + 1}</span>
              <span className="pt-0.5 text-[19px] leading-snug font-bold">{s}</span>
            </li>
          ))}
        </ol>
        <button onClick={onClose} className="mt-7 flex h-16 w-full items-center justify-center gap-2.5 rounded-2xl bg-white font-display text-[22px] font-bold text-fire-deep">
          <CheckCircle2 /> I have read the steps
        </button>
        <p className="mt-3 text-center text-[14px] text-white/80">The steps stay under Your alerts until the safety officer marks the lab safe.</p>
      </div>
    </div>
  );
}
