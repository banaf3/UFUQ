import { Command } from 'cmdk';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useState } from 'react';

import type { TeachingPlaceV2 } from '@ufuq/contracts';

import { PopPanel } from '../ui/Panel.js';

/** The city whose sky is shown: a searchable list. */
export function PlacePicker({
  places,
  placeId,
  onChoose,
}: {
  readonly places: readonly TeachingPlaceV2[];
  readonly placeId: string;
  readonly onChoose: (placeId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const place = places.find((p) => p.placeId === placeId);
  const countries = [...new Set(places.map((p) => p.country))];
  return (
    <PopPanel
      open={open}
      onOpenChange={setOpen}
      title="Choose a city"
      trigger={
        <button type="button" className="place-button">
          <MapPin aria-hidden="true" />
          <span>{place?.name ?? 'Choose a city'}</span>
          <ChevronDown aria-hidden="true" />
        </button>
      }
    >
      <Command className="command" label="Cities">
        <Command.Input placeholder="Search for a city or country" />
        <Command.List>
          <Command.Empty>
            No city matches. Try a large city nearby. Cities south of the equator are not listed,
            because al-Jady does not rise there.
          </Command.Empty>
          {countries.map((country) => (
            <Command.Group key={country} heading={country}>
              {places
                .filter((p) => p.country === country)
                .map((p) => (
                  <Command.Item
                    key={p.placeId}
                    value={p.placeId}
                    keywords={[p.name, p.country]}
                    onSelect={() => {
                      setOpen(false);
                      onChoose(p.placeId);
                    }}
                  >
                    {p.name}
                    {p.placeId === placeId && <Check aria-label="Chosen" />}
                  </Command.Item>
                ))}
            </Command.Group>
          ))}
        </Command.List>
      </Command>
    </PopPanel>
  );
}
