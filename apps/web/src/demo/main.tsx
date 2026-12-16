import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '../styles.css';
import './style.css';
import { SkyCanvas, type SkyCanvasHandle } from '../sky/SkyCanvas.js';
import {
  altAz,
  meanDirection,
  PROJECTIONS,
  greatCircleRay,
  type ProjectionId,
  type ViewState,
} from '../sky/projection.js';
import { StarCard, FigureCard } from '../explorer/ExplorerPage.js';
import {
  findOptions,
  foldName,
  skyLayers,
  skyStars,
  figureDetails,
  starDetails,
  STAR_LABEL_ID,
  FIGURE_LABEL_ID,
} from '../explorer/sky-layers.js';
import { mapSky, riyadh, type Catalogue } from './map.js';
const deg = Math.PI / 180;
const home: ViewState = {
  azimuth: 0,
  altitude: 30 * deg,
  fov: 99 * deg,
  projection: 'STEREOGRAPHIC',
};
const example = '2026-04-15T18:00:00Z';
const steps = [
  'Find the circled pair in Banāt Naʿsh al-Kubrā. Start at Merak and look toward brighter Dubhe.',
  'Continue past Dubhe for about five more gaps. Look near the end of the gold line for al-Jady (Polaris).',
  'Look straight down from al-Jady to the horizon for approximate north. N marks true north.',
];
type Place = 'Riyadh' | 'Pekan' | 'Synthetic';
type Panel = 'Data' | 'Search' | 'View' | 'About';
type Target = string | number | null;
export function Demo({ data }: { data: Catalogue }) {
  const [place, setPlace] = useState<Place>('Riyadh');
  const [when, setWhen] = useState('now');
  const [clock, setClock] = useState(Date.now);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [query, setQuery] = useState('');
  const [step, setStep] = useState(-1);
  const [target, setTarget] = useState<Target>(null);
  const [lines, setLines] = useState(true),
    [names, setNames] = useState(true),
    [ground, setGround] = useState(true);
  const [projection, setProjection] = useState(home.projection);
  const search = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<SkyCanvasHandle>(null);
  const fake = place === 'Synthetic';
  const instant = when === 'now' ? clock : Date.parse(when);
  const sky = useMemo(
    () =>
      place === 'Synthetic'
        ? data.fixtures[Number(when)]!.sky
        : mapSky(data, place === 'Riyadh' ? riyadh : data.pekan, new Date(instant)),
    [data, place, instant, when],
  );
  useEffect(() => {
    if (when !== 'now') return;
    const tick = () => {
      if (!document.hidden) setClock(Date.now);
    };
    const id = window.setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [when]);
  useEffect(() => {
    if (panel && panel !== 'Search') dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  const stars = useMemo(() => skyStars(sky), [sky]);
  const options = useMemo(() => findOptions(sky), [sky]);
  const selected = typeof target === 'string' ? figureDetails(sky, target) : null;
  const guide = step >= 0;
  const pointers = useMemo(
    () =>
      ['Merak', 'Dubhe', 'Polaris'].map(
        (name) => sky.modernNames.find((n) => n.name === name)?.starIndex ?? -1,
      ),
    [sky],
  );
  const layers = useMemo(() => {
    const result = skyLayers(sky, stars, {
      showLines: guide || lines,
      showNames: names && !guide,
      selectedFigureId: typeof target === 'string' ? target : null,
    });
    if (guide) {
      const [a, b, p] = pointers.map((i) => stars[i]!.enu);
      const color = '#ffd286';
      if (step === 1) {
        const ray = greatCircleRay(a!, b!, 5.3, 5);
        result.lines.push(
          { points: ray.points, color, width: 2, dash: [6, 4] },
          ...ray.ticks.map((points) => ({ points, color, width: 1.5 })),
        );
      }
      if (step === 2)
        result.lines.push({ points: [p!], color, width: 2, dash: [5, 4], vertical: {} });
      ['Merak', 'Dubhe', 'Al-Jady · الجدي'].forEach((text, i) => {
        if ((step === 0 && i === 2) || (step === 2 && i < 2)) return;
        result.labels.unshift({
          text,
          direction: stars[pointers[i]!]!.enu,
          priority: -10,
          font: 'bold 15px Tajawal',
          color,
          offset: i === 1 ? -24 : 24,
        });
      });
    }
    // Prefer the guidance figures at wide angles. Zooming reveals the rest.
    if (!guide)
      result.labels = result.labels.map((label) =>
        label.priority < 0
          ? label
          : {
              ...label,
              maxFov: Math.min(label.maxFov ?? Infinity, (label.priority < 0.5 ? 82 : 52) * deg),
            },
      );
    return result;
  }, [sky, stars, lines, names, guide, target, pointers, step]);
  const change = (next: Place, time: string) => {
    setPlace(next);
    setClock(Date.now);
    setWhen(time);
    setTarget(null);
    setStep(-1);
  };
  const focus = (next: Target) => {
    setTarget(next);
    setPanel(null);
    setStep(-1);
    const members =
      typeof next === 'number'
        ? [next]
        : (sky.culture?.figures.find((f) => f.figureId === next)?.memberIndices ?? []);
    const centre = meanDirection(members.map((i) => stars[i]!.enu));
    if (centre) canvas.current?.flyTo({ ...altAz(centre), fov: 65 * deg });
  };
  const guideStep = (i: number) => {
    if (i === 0) {
      change('Riyadh', example);
      setProjection(home.projection);
    }
    setStep(i);
    canvas.current?.setView({
      ...home,
      altitude: (i === 2 ? 12 : i === 0 ? 53 : 39) * deg,
      azimuth: (i === 2 ? 0 : 12) * deg,
      fov: (i === 2 ? 71 : i === 0 ? 49 : 76) * deg,
    });
  };
  const label = fake ? 'Synthetic · Test only' : place;
  const stamp = new Date(sky.utc).toLocaleString('en-GB', {
    timeZone: fake ? 'UTC' : place === 'Pekan' ? 'Asia/Kuala_Lumpur' : 'Asia/Riyadh',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const cards = { onClose: () => setTarget(null), onBack: null, onFigure: focus };
  const fixed =
    place === 'Pekan'
      ? data.scenarios
      : [{ utc: example, label: '15 Apr 2026 · 21:00 · North guide' }];
  const isCustom = when !== 'now' && !fixed.some((s) => s.utc === when);
  const searching = panel === 'Search';
  const term = foldName(query, true);
  const matches = useMemo(() => {
    if (!searching) return [];
    if (!term) {
      const visible = options.filter(
        (o) => o.indices.length && o.indices.every((i) => stars[i]!.enu[2] > 0),
      );
      const figures = visible
        .filter((o) => o.figureId)
        .sort((a, b) => b.indices.length - a.indices.length);
      const namedStars = visible
        .filter((o) => !o.figureId && o.label.includes(' — '))
        .sort((a, b) => stars[a.indices[0]!]!.magnitude - stars[b.indices[0]!]!.magnitude);
      const suggestions = figures
        .slice(0, 3)
        .flatMap((figure, index) => [figure, ...namedStars.slice(index, index + 1)]);
      return suggestions.length ? suggestions : visible.slice(0, 6);
    }
    return options
      .filter((o) => foldName(o.label, true).includes(term))
      .sort(
        (a, b) =>
          Number(foldName(b.label, true).startsWith(term)) -
          Number(foldName(a.label, true).startsWith(term)),
      )
      .slice(0, 24);
  }, [options, searching, stars, term]);
  const closeSearch = () => {
    setQuery('');
    setPanel(null);
    search.current?.blur();
  };
  const choose = (option: (typeof options)[number]) => {
    closeSearch();
    focus(option.figureId ?? option.indices[0] ?? null);
  };
  const titles = {
    Data: 'Location & time',
    View: 'Sky view',
    About: 'About UFUQ',
    Search: 'Search',
  };
  return (
    <main className="explorer demo">
      <div
        className="sky-stage"
        tabIndex={0}
        aria-label="Drag to look around. Pinch or use plus and minus to zoom."
        onKeyDown={(e) => {
          const pan: Record<string, [number, number]> = {
            ArrowLeft: [-0.1, 0],
            ArrowRight: [0.1, 0],
            ArrowUp: [0, 0.1],
            ArrowDown: [0, -0.1],
          };
          const dir = pan[e.key];
          if (dir) canvas.current?.panBy(...dir);
          if (e.key === '+' || e.key === '-') canvas.current?.zoomBy(e.key === '+' ? 0.8 : 1.25);
          if (e.key === 'Escape') {
            setTarget(null);
            setStep(-1);
          }
        }}
      >
        <SkyCanvas
          ref={canvas}
          stars={stars}
          lines={layers.lines}
          labels={layers.labels}
          initialView={home}
          showGround={guide || ground}
          showCardinals
          maxDpr={1.5}
          highlighted={
            guide
              ? step === 0
                ? pointers.slice(0, 2)
                : pointers.slice(2)
              : typeof target === 'number'
                ? [target]
                : []
          }
          ariaLabel={label + ' · ' + stamp}
          onPick={(i) => {
            if (!guide) setTarget(i);
          }}
          onPickLabel={(id) => {
            if (guide) return false;
            if (id.startsWith(STAR_LABEL_ID)) setTarget(Number(id.slice(STAR_LABEL_ID.length)));
            else if (id.startsWith(FIGURE_LABEL_ID)) setTarget(id.slice(FIGURE_LABEL_ID.length));
            else return false;
            return true;
          }}
        />
      </div>
      <header className={searching ? 'searching' : ''}>
        <button className="wordmark" onClick={() => setPanel('About')} aria-label="About UFUQ">
          UFUQ
        </button>
        <button
          className="location"
          aria-haspopup="dialog"
          title="Change dataset, location and time"
          onClick={() => setPanel('Data')}
        >
          <span>
            <strong>{fake ? 'Synthetic' : label}</strong>
            <small>
              {fake ? 'Test only' : when === 'now' ? 'Live' : guide ? 'Example' : 'Fixed'}
            </small>
          </span>
          <span>
            {stamp} {fake ? 'UTC' : place === 'Riyadh' ? 'AST' : 'MYT'}
          </span>
        </button>
        <form
          className="lookup"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (matches[0]) choose(matches[0]);
          }}
          onBlur={(e) => {
            if (searching && !e.currentTarget.contains(e.relatedTarget)) closeSearch();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              closeSearch();
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              const items = [
                search.current,
                ...e.currentTarget.querySelectorAll<HTMLButtonElement>('.result'),
              ];
              const index = items.findIndex((el) => el === e.target);
              if (index >= 0) {
                e.preventDefault();
                items[
                  (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                ]?.focus();
              }
            }
          }}
        >
          <div className="field-row">
            <button
              type="button"
              aria-label="Search"
              onClick={() => {
                setPanel('Search');
                search.current?.focus();
              }}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="M15 15l7 7" />
              </svg>
            </button>
            <input
              ref={search}
              type="text"
              dir="auto"
              enterKeyHint="search"
              aria-label="Find star or figure"
              placeholder="Search stars and figures"
              value={query}
              onFocus={() => setPanel('Search')}
              onChange={(e) => {
                setQuery(e.target.value);
                setPanel('Search');
              }}
            />
            {searching && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="Close search"
                onClick={closeSearch}
              >
                ×
              </button>
            )}
          </div>
          {searching && (
            <div className="results" onMouseDown={(e) => e.preventDefault()}>
              <small>{term ? 'Search results' : 'Above the horizon'}</small>
              <div>
                {matches.map((o) => (
                  <button type="button" className="result" key={o.label} onClick={() => choose(o)}>
                    <span>{o.label.replace(' (modern name)', '')}</span>
                    <small>
                      {o.figureId ? 'Figure' : 'Star'}
                      {o.indices.every((i) => stars[i]!.enu[2] < 0) ? ' · Below horizon' : ''}
                    </small>
                  </button>
                ))}
              </div>
              {!matches.length && <p>No matches. Try an Arabic name or transliteration.</p>}
            </div>
          )}
        </form>
      </header>
      <div className="caption">
        <span className="demo-status">
          <strong>Portfolio demo</strong>
          <span aria-hidden="true"> · </span>More lessons planned
        </span>
        <span>{fake ? 'Synthetic test sky' : 'Approximate sky · Daylight hidden'}</span>
      </div>
      <div className="zoom">
        <button className="view" onClick={() => setPanel('View')} title="Projection and reset view">
          View
        </button>
        <button aria-label="Zoom in" onClick={() => canvas.current?.zoomBy(0.8)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => canvas.current?.zoomBy(1.25)}>
          −
        </button>
      </div>
      {typeof target === 'number' && <StarCard {...cards} details={starDetails(sky, target)} />}
      {selected && <FigureCard {...cards} details={selected} sky={sky} onStar={focus} />}
      {guide ? (
        <section className="guide">
          <small>LEARN TO FIND NORTH · {step + 1} / 3 · RIYADH</small>
          <p>{steps[step]}</p>
          <div>
            <button onClick={() => change('Riyadh', 'now')}>Back to now</button>
            <button className="gold" onClick={() => (step < 2 ? guideStep(step + 1) : setStep(-1))}>
              {step < 2 ? 'Next →' : 'Explore this sky'}
            </button>
          </div>
        </section>
      ) : (
        <nav aria-label="Sky controls">
          <div role="group" aria-label="Sky layers">
            <button aria-pressed={lines} onClick={() => setLines((v) => !v)}>
              <svg
                viewBox="0 0 24 24"
                width="23"
                height="23"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 17 9 6l7 7 5-9" />
                <g fill="currentColor">
                  <circle cx="4" cy="17" r="2" />
                  <circle cx="9" cy="6" r="2" />
                  <circle cx="16" cy="13" r="2" />
                  <circle cx="21" cy="4" r="2" />
                </g>
              </svg>
              Lines
            </button>
            <button aria-pressed={names} onClick={() => setNames((v) => !v)}>
              <svg
                viewBox="0 0 24 24"
                width="23"
                height="23"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 8V5h14v3M10 5v14m-4 0h8M17 12h5m-5 4h4" />
              </svg>
              Names
            </button>
            <button aria-pressed={ground} onClick={() => setGround((v) => !v)}>
              <svg
                viewBox="0 0 24 24"
                width="23"
                height="23"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2 17h20M5 21h14M2 14l6-7 5 6 3-3 6 5" />
                <circle cx="16" cy="5" r="2" />
              </svg>
              Ground
            </button>
          </div>
          <button className="north" onClick={() => guideStep(0)}>
            <svg
              viewBox="0 0 44 44"
              width="38"
              height="38"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <circle cx="22" cy="22" r="17" strokeOpacity=".55" />
              <path d="M1 22h6m30 0h6M22 1v5m0 32v5M8 8l3 3m22 22 3 3M8 36l3-3m22-22 3-3" />
              <g transform="rotate(24 22 22)">
                <path d="M22 8l5 14-5 14-5-14z" />
                <path fill="currentColor" d="M22 8l5 14H17z" />
              </g>
            </svg>
            <span>
              Learn to find north<small>3 steps · Riyadh</small>
            </span>
          </button>
        </nav>
      )}
      <dialog
        ref={dialog}
        onCancel={() => setPanel(null)}
        data-panel={panel}
        aria-label={panel ? titles[panel] : 'Options'}
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            setPanel(null);
        }}
      >
        <div className="heading">
          <h2>{panel && titles[panel]}</h2>
          <button aria-label="Close panel" onClick={() => setPanel(null)}>
            ×
          </button>
        </div>
        {panel === 'Data' && (
          <>
            <label>
              Dataset
              <select
                value={place}
                onChange={(e) => {
                  const next = e.target.value as Place;
                  change(next, next === 'Synthetic' ? '0' : 'now');
                }}
              >
                <option value="Riyadh">Riyadh · Hipparcos</option>
                <option value="Pekan">UMPSA Pekan · Hipparcos</option>
                <option value="Synthetic">Synthetic fixture · Test only</option>
              </select>
            </label>
            {fake ? (
              <label>
                Scenario
                <select value={when} onChange={(e) => setWhen(e.target.value)}>
                  {data.fixtures.map(({ label }, i) => (
                    <option key={label} value={i}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label>
                  Scenario
                  <select
                    value={isCustom ? 'custom' : when}
                    onChange={(e) => {
                      const v = e.target.value;
                      change(place, v === 'custom' ? new Date().toISOString() : v);
                    }}
                  >
                    <option value="now">Live · Local time</option>
                    {fixed.map((s) => (
                      <option value={s.utc} key={s.utc}>
                        {s.label}
                      </option>
                    ))}
                    <option value="custom">Custom date and time (UTC)</option>
                  </select>
                </label>
                {isCustom && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      change(
                        place,
                        new Date(
                          String(new FormData(e.currentTarget).get('utc')) + 'Z',
                        ).toISOString(),
                      );
                      setPanel(null);
                    }}
                  >
                    <label>
                      Date and time (UTC)
                      <input
                        name="utc"
                        type="datetime-local"
                        required
                        min="2025-01-01T00:00"
                        max="2030-12-31T23:59"
                        defaultValue={when.slice(0, 16)}
                      />
                    </label>
                    <button className="gold">Apply UTC</button>
                  </form>
                )}
              </>
            )}
            <p>
              {fake
                ? 'These stars are invented for testing.'
                : 'Live follows your device clock. Daylight is hidden so you can explore at any hour.'}
            </p>
            {(!isCustom || fake) && (
              <button className="gold" onClick={() => setPanel(null)}>
                Show sky
              </button>
            )}
          </>
        )}
        {panel === 'View' && (
          <>
            <label>
              Projection
              <select
                value={projection}
                onChange={(e) => {
                  const next = e.target.value as ProjectionId;
                  setProjection(next);
                  canvas.current?.setView({
                    projection: next,
                    fov: Math.min(canvas.current.getTarget().fov, PROJECTIONS[next].maxFov),
                  });
                }}
              >
                {Object.values(PROJECTIONS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => {
                canvas.current?.setView(home);
                setProjection(home.projection);
                setPanel(null);
                setTarget(null);
              }}
            >
              Reset view
            </button>
          </>
        )}
        {panel === 'About' && (
          <>
            <h3>Portfolio demo</h3>
            <p>
              Explore the Arabic sky or try a three-step lesson on finding north over Riyadh. More
              lessons are planned.
            </p>
            <p>
              By Abdullah Ba Nafea ·{' '}
              <a href="https://github.com/banaf3/UFUQ">View project on GitHub</a>
            </p>
            <p>
              {sky.stars.count.toLocaleString('en')} stars · {sky.culture?.figures.length} figures ·{' '}
              {sky.utc}
            </p>
            <p>
              The gold guide is a modern teaching aid. Cultural identifications are under review.
            </p>
            <p>
              Educational preview only. Positions use approximate Earth rotation, monthly sky
              orientation and linear star motion. Atmospheric effects, daylight and light pollution
              are omitted. Unsuitable for navigation or assessment.
            </p>
            <a href="https://digital.library.unt.edu/explore/locations/p15359/">
              Riyadh coordinates · GeoNames via UNT
            </a>
            {data.credits.map((c) => (
              <p key={c}>{c}</p>
            ))}
            <a href="https://creativecommons.org/licenses/by-nc/3.0/igo/">
              ESA licence · Derived star positions
            </a>
          </>
        )}
      </dialog>
    </main>
  );
}
const root = createRoot(document.getElementById('root')!);
fetch('./sky.json')
  .then(async (r) => {
    if (!r.ok) throw Error('Sky unavailable');
    return r.json() as Promise<Catalogue>;
  })
  .then((data) => root.render(<Demo data={data} />))
  .catch(() =>
    root.render(
      <p>
        Could not open the sky. <a href="./">Try again</a>
      </p>,
    ),
  );
