import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { Siren, ScrollText, Volume2, VolumeX, LogOut, CloudFog, RotateCcw, Network } from 'lucide-react';
import { api, setUser, getUser } from '../lib/api.js';
import { unlock, soundReady, tick } from '../lib/sound.js';
import { Brand, ConnectionDot } from './bits.jsx';

export function AdminRail({ connected, openCount, fleet = { running: false, cut: false } }) {
  const nav = useNavigate();
  const user = getUser();
  const [join, setJoin] = useState(null);
  const [sound, setSound] = useState(soundReady());
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => { api('/join').then(setJoin).catch(() => {}); }, []);
  useEffect(() => { if (!confirmReset) return; const t = setTimeout(() => setConfirmReset(false), 4000); return () => clearTimeout(t); }, [confirmReset]);

  const link = ({ isActive }) => clsx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-[16px] transition-colors',
    isActive ? 'bg-white/12 font-bold text-white' : 'text-white/70 hover:bg-white/6 hover:text-white');

  return (
    <aside className="flex w-[248px] shrink-0 flex-col bg-slate px-4 py-5 text-white">
      <Brand light sub="Admin dashboard" />

      <nav className="mt-8 space-y-1" aria-label="Main">
        <NavLink to="/admin" className={link}>
          <Siren size={20} /> Live alerts
          {openCount > 0 && <span className="tabular ml-auto rounded-full bg-saffron px-2 text-[13px] font-bold text-slate">{openCount}</span>}
        </NavLink>
        <NavLink to="/log" className={link}><ScrollText size={20} /> Incident log</NavLink>
      </nav>

      {join && (
        <div className="mt-8 rounded-2xl bg-paper p-4 text-ink">
          <div className="mx-auto w-[148px]" dangerouslySetInnerHTML={{ __html: join.svg }} aria-label="QR code to open LabGuard on a phone" role="img" />
          <p className="mt-3 text-center text-[14px] font-bold leading-snug">Scan to report from a phone</p>
          <p className="tabular mt-0.5 text-center text-[12px] [overflow-wrap:anywhere] text-muted">{join.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</p>
        </div>
      )}

      <div className="mt-auto space-y-1 pt-6">
        <button
          onClick={() => { unlock(); setTimeout(() => { setSound(soundReady()); tick(); }, 50); }}
          className={clsx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px]',
            sound ? 'text-white/70 hover:bg-white/6' : 'bg-saffron font-bold text-slate')}>
          {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
          {sound ? 'Alert sound on' : 'Turn on alert sound'}
        </button>

        <div className="my-3 h-px bg-white/10" />
        <p className="px-3 text-[12px] text-white/45">Presenter controls</p>
        <button onClick={() => api('/demo/simulate-sensor', { method: 'POST' })}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] text-white/70 hover:bg-white/6 hover:text-white">
          <CloudFog size={19} /> Simulate smoke <kbd className="ml-auto rounded border border-white/25 px-1.5 text-[12px]">S</kbd>
        </button>
        <button id="fleet-control"
          onClick={() => api('/demo/fleet', { method: 'POST', body: { action: !fleet.running ? 'start' : fleet.cut ? 'restore' : 'cut' } })}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] text-white/70 hover:bg-white/6 hover:text-white">
          <Network size={19} /> {!fleet.running ? 'Start Lab 4 PCs' : fleet.cut ? 'Restore Lab 4 switch' : 'Cut Lab 4 switch'}
          <kbd className="ml-auto rounded border border-white/25 px-1.5 text-[12px]">L</kbd>
        </button>
        <button
          onClick={() => { if (confirmReset) { api('/demo/reset', { method: 'POST' }); setConfirmReset(false); } else setConfirmReset(true); }}
          className={clsx('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px]',
            confirmReset ? 'bg-fire font-bold text-white' : 'text-white/70 hover:bg-white/6 hover:text-white')}>
          <RotateCcw size={19} /> {confirmReset ? 'Click again to reset' : 'Reset demo data'}
        </button>

        <div className="my-3 h-px bg-white/10" />
        <div className="flex items-center justify-between px-3">
          <ConnectionDot connected={connected} onDark />
          <button onClick={() => { setUser(null); nav('/'); }} className="inline-flex items-center gap-1.5 text-[14px] text-white/70 hover:text-white">
            <LogOut size={16} /> Sign out
          </button>
        </div>
        <p className="px-3 text-[12px] text-white/45">{user?.name}</p>
      </div>
    </aside>
  );
}
