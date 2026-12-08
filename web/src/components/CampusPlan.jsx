import clsx from 'clsx';

// Each block is drawn as a building in elevation: floors stacked, labs as rooms.
// A room takes its alert colour, so the plan answers "where?" before any card is read.
export function CampusPlan({ labs, highlightLabId }) {
  const blocks = [...new Set(labs.map(l => l.block))].sort();
  const topFloor = Math.max(1, ...labs.map(l => l.floor));
  const floors = Array.from({ length: topFloor }, (_, i) => topFloor - i);

  return (
    <section aria-labelledby="plan-title" className="rounded-2xl border border-line bg-paper p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="plan-title" className="font-display text-[22px] font-bold">Campus</h2>
        <ul className="flex gap-4 text-[13px] text-muted">
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-sm border-2 border-teal bg-teal-soft" />All clear</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-sm border-2 border-saffron bg-saffron-soft" />IT fault</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-fire" />Emergency</li>
        </ul>
      </div>

      <div className="mt-4 flex items-end gap-3">
        {blocks.map(b => {
          const widest = Math.max(1, ...floors.map(f => labs.filter(l => l.block === b && l.floor === f).length));
          return (
          <div key={b} className="flex min-w-0 flex-col" style={{ flex: widest }}>
            <div className="rounded-t-lg border-2 border-b-0 border-slate/80 bg-mist/40 p-1.5">
              {floors.map(f => {
                const rooms = labs.filter(l => l.block === b && l.floor === f);
                return (
                  <div key={f} className={clsx('flex gap-1.5', f !== 1 && 'mb-1.5')}>
                    {rooms.length ? rooms.map(l => <Room key={l.id} lab={l} highlight={l.id === highlightLabId} />) : (
                      <div className="plan-hatch h-[64px] flex-1 rounded-md" aria-hidden="true" />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="h-[3px] rounded-full bg-slate" aria-hidden="true" />
            <div className="mt-1.5 text-center font-display text-[15px] font-semibold text-slate">Block {b}</div>
          </div>
          );
        })}
      </div>
      <p className="mt-2 text-[13px] text-muted">Upper rows are floor 2. Hatched areas have no monitored lab.</p>
    </section>
  );
}

function Room({ lab, highlight }) {
  const s = lab.status;
  return (
    <div
      className={clsx(
        'flex h-[64px] min-w-0 flex-1 flex-col justify-between rounded-md border-2 px-2 py-1.5 transition-colors duration-500',
        s === 'ok' && 'border-teal/70 bg-teal-soft text-teal-deep',
        s === 'warning' && 'border-saffron bg-saffron-soft text-saffron-ink',
        s === 'critical' && 'animate-room border-fire bg-fire text-white',
        highlight && 'outline-3 outline-offset-2 outline-peri',
      )}
      title={`${lab.name}, room ${lab.room}: ${s === 'ok' ? 'all clear' : `${lab.openCount} open alert${lab.openCount > 1 ? 's' : ''}`}`}
    >
      <div className="flex items-baseline justify-between gap-1">
        <span className="truncate font-display text-[19px] leading-none font-bold">{lab.name}</span>
        {lab.openCount > 0 && (
          <span className={clsx('tabular grid size-5 shrink-0 place-items-center rounded-full text-[12px] font-bold',
            s === 'critical' ? 'bg-white text-fire-deep' : 'bg-saffron text-white')}>
            {lab.openCount}
          </span>
        )}
      </div>
      <span className={clsx('num text-[13px]', s === 'critical' ? 'text-white/85' : 'opacity-80')}>{lab.room}</span>
    </div>
  );
}
