import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { PopPanel } from '../ui/Panel.js';
import { foldName, type findOptions } from './sky-layers.js';

type FindOption = ReturnType<typeof findOptions>[number];

/** Names that start with the typed text come first, and Arabic names before modern ones. */
function rank(value: string, search: string): number {
  const query = foldName(search, true);
  const names = value.split(' — ').map((name) => foldName(name, true));
  if (!names.some((name) => name.includes(query))) return 0;
  const starts = names.some((name) => name.startsWith(query) || name.startsWith(`al${query}`));
  return (starts ? 0.8 : 0.3) + (names.length > 1 ? 0.2 : 0);
}

/** Finds a star or figure by its name in English letters or in Arabic. */
export function StarSearch({
  options,
  onFind,
}: {
  readonly options: readonly FindOption[];
  readonly onFind: (option: FindOption) => void;
}) {
  const [open, setOpen] = useState(false);
  // Arabic names lead the list before anything is typed.
  const ordered = useMemo(() => {
    const modern = (option: FindOption) => option.label.endsWith('(modern name)');
    return [...options.filter((o) => !modern(o)), ...options.filter(modern)];
  }, [options]);
  return (
    <PopPanel
      open={open}
      onOpenChange={setOpen}
      title="Find a star or figure"
      align="end"
      trigger={
        <button type="button" className="search-button" aria-label="Find a star or figure">
          <Search aria-hidden="true" />
          <span>Find a star</span>
        </button>
      }
    >
      <Command className="command" label="Stars and figures" filter={rank}>
        <Command.Input placeholder="Type a name, in English or Arabic" />
        <Command.List>
          <Command.Empty>No match. Try another spelling or the Arabic name.</Command.Empty>
          {ordered.map((option) => (
            <Command.Item
              key={option.label}
              value={option.label}
              onSelect={() => {
                setOpen(false);
                onFind(option);
              }}
            >
              {option.label.split(' — ').map((name, index) => (
                <bdi key={name} className={index === 0 ? undefined : 'arabic'}>
                  {name}
                </bdi>
              ))}
            </Command.Item>
          ))}
        </Command.List>
      </Command>
    </PopPanel>
  );
}
