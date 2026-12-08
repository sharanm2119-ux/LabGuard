export const clock = iso => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const dateShort = iso => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });

export function ago(iso) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function duration(seconds) {
  if (seconds == null) return null;
  if (seconds < 60) return `${seconds} s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export const where = lab => `Block ${lab.block}, floor ${lab.floor}, room ${lab.room}`;

export function incidentTitle(inc) {
  if (inc.system) return `${inc.typeLabel} in ${inc.lab.name}, ${inc.system.label}`;
  return `${inc.typeLabel} in ${inc.lab.name}`;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
