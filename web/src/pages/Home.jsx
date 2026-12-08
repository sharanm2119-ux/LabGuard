import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { MonitorSmartphone, LayoutDashboard, ShieldAlert, Delete, ArrowLeft } from 'lucide-react';
import { api, getUser, setUser } from '../lib/api.js';
import { unlock } from '../lib/sound.js';
import { BrandMark } from '../components/bits.jsx';

const HOME_FOR = { instructor: '/report', admin: '/admin', safety: '/safety' };

const ROLES = [
  { key: 'instructor', icon: MonitorSmartphone, title: 'Lab instructor', line: 'Report a problem in your lab', tone: 'bg-peri-soft text-peri-ink' },
  { key: 'admin', icon: LayoutDashboard, title: 'Network admin', line: 'See and fix live alerts', tone: 'bg-teal-soft text-teal-deep' },
  { key: 'safety', icon: ShieldAlert, title: 'Safety officer', line: 'Get emergency alerts and steps', tone: 'bg-fire-soft text-fire-ink' },
];

export default function Home() {
  const nav = useNavigate();
  const [role, setRole] = useState(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const u = getUser();
    if (u) nav(HOME_FOR[u.role], { replace: true });
  }, [nav]);

  const submit = async p => {
    setBusy(true); setError(null);
    try {
      const { user } = await api('/login', { method: 'POST', body: { pin: p } });
      if (role && user.role !== role) throw new Error(`That PIN belongs to the ${user.name}. Pick that role or use another PIN.`);
      setUser(user);
      unlock(); // this tap counts as permission to play alert sounds later
      nav(HOME_FOR[user.role]);
    } catch (e) {
      setError(e.message); setPin('');
    } finally { setBusy(false); }
  };

  const press = d => {
    if (busy) return;
    const p = (pin + d).slice(0, 4);
    setPin(p); setError(null);
    if (p.length === 4) submit(p);
  };

  return (
    <main className="min-h-dvh bg-slate text-white">
      <div className="mx-auto grid min-h-dvh max-w-6xl gap-10 px-5 py-10 md:grid-cols-[1.1fr_1fr] md:items-center md:px-10">
        <section>
          <BrandMark size={52} />
          <h1 className="mt-6 font-display text-[64px] leading-[0.95] font-bold md:text-[88px]">LabGuard</h1>
          <p className="mt-4 max-w-[30ch] text-[20px] leading-snug text-white/80 md:text-[24px]">
            Report a lab problem in one tap. The right person sees where it is, what is wrong and what to do.
          </p>
          <div className="mt-8 hidden items-center gap-6 text-[14px] text-white/55 md:flex">
            <span>Team Eclipse</span>
            <span className="h-4 w-px bg-white/25" />
            <span>THINK MIT Pitchfest, Care and Safety</span>
          </div>
        </section>

        <section className="rounded-3xl bg-paper p-5 text-ink md:p-7">
          {!role ? (
            <>
              <h2 className="font-display text-[28px] font-bold">Sign in as</h2>
              <ul className="mt-4 space-y-3">
                {ROLES.map(r => (
                  <li key={r.key}>
                    <button onClick={() => setRole(r.key)}
                      className="flex w-full items-center gap-4 rounded-2xl border border-line bg-paper p-4 text-left transition-colors hover:border-slate/40 hover:bg-mist">
                      <span className={clsx('grid size-12 place-items-center rounded-xl', r.tone)}><r.icon size={24} /></span>
                      <span>
                        <span className="block font-display text-[22px] font-bold leading-tight">{r.title}</span>
                        <span className="text-[15px] text-muted">{r.line}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <PinPad
              title={ROLES.find(r => r.key === role).title}
              pin={pin} error={error} busy={busy}
              onPress={press}
              onDelete={() => setPin(p => p.slice(0, -1))}
              onBack={() => { setRole(null); setPin(''); setError(null); }}
            />
          )}
        </section>
      </div>
    </main>
  );
}

function PinPad({ title, pin, error, busy, onPress, onDelete, onBack }) {
  useEffect(() => {
    const k = e => {
      if (/^\d$/.test(e.key)) onPress(e.key);
      else if (e.key === 'Backspace') onDelete();
      else if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onPress, onDelete, onBack]);

  return (
    <div>
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-[15px] text-muted hover:text-ink"><ArrowLeft size={16} /> All roles</button>
      <h2 className="mt-3 font-display text-[28px] font-bold">{title}</h2>
      <p className="text-[15px] text-muted">Enter your 4-digit PIN.</p>
      <div className="mt-5 flex gap-3" aria-live="polite" aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map(i => (
          <span key={i} className={clsx('grid h-14 flex-1 place-items-center rounded-xl border-2 text-[28px]',
            error ? 'border-fire' : i < pin.length ? 'border-teal bg-teal-soft' : 'border-line')}>
            {i < pin.length ? <span className="size-3 rounded-full bg-teal-deep" /> : null}
          </span>
        ))}
      </div>
      <p className="mt-2 min-h-[22px] text-[14px] text-fire-ink" role="alert">{error}</p>
      <div className="mt-2 grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
          <Key key={d} onClick={() => onPress(d)} disabled={busy}>{d}</Key>
        ))}
        <span />
        <Key onClick={() => onPress('0')} disabled={busy}>0</Key>
        <Key onClick={onDelete} disabled={busy} label="Delete last digit"><Delete size={22} /></Key>
      </div>
      <p className="mt-4 text-[13px] text-muted">Demo PINs: instructor 1111 (Lab 3) or 1115 (Lab 5, the smoke sensor lab), admin 2222, safety officer 3333.</p>
    </div>
  );
}

const Key = ({ children, label, ...p }) => (
  <button {...p} aria-label={label}
    className="tabular grid h-14 place-items-center rounded-xl bg-mist font-display text-[26px] font-semibold text-ink transition-colors hover:bg-mist-deep active:bg-line">
    {children}
  </button>
);
