import { useEffect, useRef, useState, useCallback } from 'react';
import { api, getSocket } from './api.js';

// One hook for everything live: labs, open incidents, the sensor and stats.
// onEvent lets a screen react to arrivals (sound, flash) without owning the data.
export function useLive({ onEvent } = {}) {
  const [state, setState] = useState({ ready: false, labs: [], incidents: [], sensor: null, stats: null, issueTypes: {}, agents: [], fleet: { running: false, cut: false }, connected: false, error: null });
  const cb = useRef(onEvent);
  cb.current = onEvent;

  const load = useCallback(async () => {
    try {
      const d = await api('/bootstrap');
      setState(s => ({ ...s, ...d, ready: true, error: null }));
    } catch (e) {
      setState(s => ({ ...s, error: e.message }));
    }
  }, []);

  useEffect(() => {
    load();
    const s = getSocket();
    const upsert = (list, inc) => {
      const rest = list.filter(i => i.id !== inc.id);
      return inc.status === 'resolved' ? rest : [inc, ...rest];
    };
    const handlers = {
      connect: () => { setState(st => ({ ...st, connected: true })); load(); },
      disconnect: () => setState(st => ({ ...st, connected: false })),
      'incident:new': inc => { setState(st => ({ ...st, incidents: upsert(st.incidents, inc) })); cb.current?.('new', inc); },
      'incident:updated': inc => { setState(st => ({ ...st, incidents: upsert(st.incidents, inc) })); cb.current?.('updated', inc); },
      'labs:status': labs => setState(st => ({ ...st, labs })),
      stats: stats => setState(st => ({ ...st, stats })),
      'sensor:reading': sensor => setState(st => ({ ...st, sensor })),
      agents: agents => setState(st => ({ ...st, agents })),
      fleet: fleet => setState(st => ({ ...st, fleet })),
      'demo:reset': () => { load(); cb.current?.('reset'); },
    };
    for (const [k, f] of Object.entries(handlers)) s.on(k, f);
    if (s.connected) setState(st => ({ ...st, connected: true }));
    return () => { for (const [k, f] of Object.entries(handlers)) s.off(k, f); };
  }, [load]);

  return { ...state, reload: load };
}

const RANK = { critical: 0, high: 1, medium: 2 };
export const bySeverity = (a, b) => RANK[a.severity] - RANK[b.severity] || b.createdAt.localeCompare(a.createdAt);

// Re-render every few seconds so "2 min ago" stays true.
export function useTick(ms = 15000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set(n => n + 1), ms); return () => clearInterval(t); }, [ms]);
}
