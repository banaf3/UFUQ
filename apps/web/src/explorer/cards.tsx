/** The information cards of the explorer: a star, or a figure with its stars. */
import { ArrowLeft, X } from 'lucide-react';

import type { SkyFigureV2, SkyReferenceV2, SkyViewV2 } from '@ufuq/contracts';

import type { FigureDetails, StarDetails } from './sky-layers.js';
import { brightnessWords, plainStarName } from './star-words.js';

/** The card title: the name in English letters first, the Arabic script under it. */
function NameTitle({
  arabic,
  transliteration,
}: {
  readonly arabic: string;
  readonly transliteration: string;
}) {
  return (
    <hgroup className="name-title">
      <h2>{transliteration}</h2>
      <p lang="ar" dir="rtl">
        {arabic}
      </p>
    </hgroup>
  );
}

/** A name in English letters, then its Arabic script. */
function Name({
  arabic,
  transliteration,
}: {
  readonly arabic: string;
  readonly transliteration: string | null;
}) {
  return (
    <>
      {transliteration && <span className="transliteration">{transliteration}</span>}
      {transliteration && ' '}
      <span lang="ar" dir="rtl" className="arabic">
        {arabic}
      </span>
    </>
  );
}

function AlternativeNames({
  names,
}: {
  readonly names: readonly { readonly arabic: string; readonly transliteration: string | null }[];
}) {
  if (names.length === 0) return null;
  return (
    <p className="alt-names">
      Also called{' '}
      {names.map((name, i) => (
        <span key={name.arabic}>
          {i > 0 && ', '}
          <Name arabic={name.arabic} transliteration={name.transliteration} />
        </span>
      ))}
    </p>
  );
}

function FigureLink({
  figure,
  onFigure,
}: {
  readonly figure: SkyFigureV2;
  readonly onFigure: (figureId: string) => void;
}) {
  return (
    <button type="button" className="link" onClick={() => onFigure(figure.figureId)}>
      <Name arabic={figure.arabic} transliteration={figure.transliteration} />
    </button>
  );
}

/** The works a card draws on, listed only here and shown when the reader opens them. */
function References({ items }: { readonly items: readonly SkyReferenceV2[] }) {
  if (items.length === 0) return null;
  return (
    <section className="references" aria-label="References">
      <details>
        <summary>References ({items.length})</summary>
        <ul>
          {items.map((item) => (
            <li key={item.title}>
              {item.title}
              {item.detail && `, ${item.detail}`}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** Close, and Back to the previous card when the reader came from one. */
function CardButtons({
  onClose,
  onBack,
}: {
  readonly onClose: () => void;
  readonly onBack: (() => void) | null;
}) {
  return (
    <>
      {onBack && (
        <button type="button" className="card-back" aria-label="Back" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Back
        </button>
      )}
      <button type="button" className="icon-button close" aria-label="Close" onClick={onClose}>
        <X aria-hidden="true" />
      </button>
    </>
  );
}

/** Star card: the name and what the sources tell of it, then the modern origin. */
export function StarCard({
  details,
  onClose,
  onBack,
  onFigure,
}: {
  readonly details: StarDetails;
  readonly onClose: () => void;
  readonly onBack: (() => void) | null;
  readonly onFigure: (figureId: string) => void;
}) {
  const { arabic, modern } = details;
  return (
    <aside className="info-card" aria-label="Selected star">
      <CardButtons onClose={onClose} onBack={onBack} />
      {arabic ? (
        <NameTitle arabic={arabic.arabic} transliteration={arabic.transliteration} />
      ) : (
        <h2>{modern?.name ?? 'A star without a traditional name'}</h2>
      )}
      <p className="brightness">{brightnessWords(details.magnitude)}</p>
      {arabic && (
        <section className="tradition" aria-label="Arabic tradition">
          <AlternativeNames names={arabic.alternativeNames} />
          {arabic.about && <p className="about">{arabic.about}</p>}
        </section>
      )}
      {details.figures.length > 0 && (
        <section className="figures">
          <h3>Part of</h3>
          <ul>
            {details.figures.map((figure) => (
              <li key={figure.figureId}>
                <FigureLink figure={figure} onFigure={onFigure} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {modern && (
        <section className="origin" aria-label="Modern name">
          <h3>Modern name</h3>
          <details className="etymology">
            <summary>
              <strong>{modern.name}</strong> ({modern.language} origin)
            </summary>
            <p>{modern.origin}</p>
          </details>
        </section>
      )}
      <References
        items={[
          ...(arabic?.references ?? []),
          ...(modern ? [{ title: 'IAU Working Group on Star Names (CC BY)', detail: null }] : []),
        ].filter((item, i, all) => all.findIndex((other) => other.title === item.title) === i)}
      />
    </aside>
  );
}

/** Figure card: names, what the sources tell of it, its larger and smaller figures, its stars. */
export function FigureCard({
  details,
  sky,
  onClose,
  onBack,
  onFigure,
  onStar,
}: {
  readonly details: FigureDetails;
  readonly sky: SkyViewV2 | null;
  readonly onClose: () => void;
  readonly onBack: (() => void) | null;
  readonly onFigure: (figureId: string) => void;
  readonly onStar: (index: number) => void;
}) {
  const { figure, parent, children, members } = details;
  // Only stars that have a name are worth a link; the rest are counted.
  const named = members.filter(
    ({ index, name }) => name || sky?.modernNames.some((modern) => modern.starIndex === index),
  );
  const unnamed = members.length - named.length;
  return (
    <aside className="info-card" aria-label="Selected figure">
      <CardButtons onClose={onClose} onBack={onBack} />
      <NameTitle arabic={figure.arabic} transliteration={figure.transliteration} />
      <section className="tradition" aria-label="Arabic tradition">
        <AlternativeNames names={figure.alternativeNames} />
        {figure.about && <p className="about">{figure.about}</p>}
      </section>
      {(parent || children.length > 0) && (
        <section className="figures">
          {parent && (
            <>
              <h3>Part of</h3>
              <FigureLink figure={parent} onFigure={onFigure} />
            </>
          )}
          {children.length > 0 && (
            <>
              <h3>Contains</h3>
              <ul>
                {children.map((child) => (
                  <li key={child.figureId}>
                    <FigureLink figure={child} onFigure={onFigure} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <section className="figures">
        <h3>Stars ({members.length})</h3>
        <ul className="members">
          {named.map(({ index, name }) => (
            <li key={index}>
              <button type="button" className="link" onClick={() => onStar(index)}>
                {name ? (
                  <Name arabic={name.arabic} transliteration={name.transliteration} />
                ) : sky ? (
                  plainStarName(sky, index)
                ) : null}
              </button>
            </li>
          ))}
        </ul>
        {unnamed > 0 && (
          <p className="unnamed">
            {named.length > 0
              ? `and ${unnamed} ${unnamed === 1 ? 'star' : 'stars'} without a name`
              : 'None of them has a name of its own.'}
          </p>
        )}
      </section>
      <References items={figure.references} />
    </aside>
  );
}
