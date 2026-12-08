import clsx from 'clsx';
import { Cpu } from 'lucide-react';

const W = 440, H = 96;

export function SensorPanel({ sensor }) {
  if (!sensor) return null;
  const hist = sensor.history || [];
  const value = sensor.last_value ?? null;
  const over = value != null && value >= sensor.threshold;
  const neverSeen = !sensor.last_seen;
  const offline = !neverSeen && !sensor.online;

  const pts = hist.slice(-40);
  const x = i => (pts.length < 2 ? W : (i / (pts.length - 1)) * W);
  const y = v => H - (v / 100) * H;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const area = pts.length > 1 ? `${line} L${W} ${H} L0 ${H} Z` : '';

  const state = neverSeen ? { text: 'Waiting for the sensor', cls: 'bg-mist text-muted' }
    : offline ? { text: 'No reading for 8 s, check the ESP32', cls: 'bg-saffron-soft text-saffron-ink' }
    : over ? { text: 'Above the alert level', cls: 'bg-fire text-white' }
    : { text: 'Normal', cls: 'bg-teal-soft text-teal-deep' };

  return (
    <section aria-labelledby="sensor-title" className="rounded-2xl border border-line bg-paper p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="sensor-title" className="flex items-center gap-2 font-display text-[22px] font-bold"><Cpu size={20} /> Smoke sensor, {sensor.lab.name}</h2>
          <p className="text-[13px] text-muted">{sensor.label}. Alerts at {sensor.threshold}% for two readings in a row.</p>
        </div>
        <div className="text-right">
          {value == null ? (
            <div className="pt-1 text-[14px] whitespace-nowrap text-muted">No reading yet</div>
          ) : (
            <div className={clsx('num text-[44px] leading-none font-bold', over ? 'text-fire' : 'text-ink')}>
              {Math.round(value)}<span className="text-[22px] text-muted">%</span>
            </div>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-[96px] w-full" preserveAspectRatio="none" role="img"
        aria-label={value == null ? 'No readings yet' : `Smoke level ${Math.round(value)} percent`}>
        <rect x="0" y={y(sensor.threshold)} width={W} height={H - y(sensor.threshold)} fill="#eef2ef" />
        {area && <path d={area} fill={over ? '#f9dedb' : '#d6ebe5'} />}
        {line && <path d={line} fill="none" stroke={over ? '#d9484a' : '#1f7a6d'} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
        <line x1="0" x2={W} y1={y(sensor.threshold)} y2={y(sensor.threshold)} stroke="#d9484a" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
        <span>Last 80 seconds</span>
        <span className="text-fire-ink">Alert level {sensor.threshold}%</span>
      </div>

      <div className={clsx('mt-3 rounded-lg px-3 py-2 text-[14px] font-bold', state.cls)}>{state.text}</div>
    </section>
  );
}
