import { REGISTRY, type RegistryEntry, searchRegistry } from '@exogenesis/core';
import { useMemo, useState } from 'react';
import { EXAMPLES, type Example } from '../lib/examples';

type Tab = 'reference' | 'functions' | 'examples';

const CATEGORY_LABELS: Record<string, string> = {
  structure: 'Structure',
  statement: 'Statements',
  declaration: 'Variables',
  'control-flow': 'Control flow',
  function: 'Functions',
  operator: 'Operators',
  literal: 'Values',
  exception: 'Exceptions',
  comment: 'Comments',
  builtin: 'The Resistance (stdlib)',
  reserved: 'Reserved',
};

interface Props {
  onInsert(text: string): void;
  onLoadExample(e: Example): void;
  activeExample: string | null;
}

export function Sidebar({ onInsert, onLoadExample, activeExample }: Props) {
  const [tab, setTab] = useState<Tab>('reference');
  const [query, setQuery] = useState('');

  return (
    <aside className="flex h-full min-w-0 flex-col bg-panel" aria-label="Reference sidebar">
      <div className="flex border-b border-line text-[11px] uppercase tracking-[0.14em]" role="tablist">
        {(['reference', 'functions', 'examples'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex-1 px-2 py-2 transition-colors ${tab === t ? 'text-cyan border-b border-cyan -mb-px' : 'text-dim hover:text-ink'}`}
          >
            {t === 'reference' ? 'Keywords' : t === 'functions' ? 'Functions' : 'Examples'}
          </button>
        ))}
      </div>
      {tab !== 'examples' && (
        <div className="border-b border-line p-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'functions' ? 'Search functions… (e.g. length)' : 'Search titles or "while", "print"…'}
            className="w-full rounded-sm border border-line bg-void px-2 py-1.5 text-[12px] text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none"
            aria-label="Search the keyword reference"
          />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'examples' ? (
          <ExampleList onLoad={onLoadExample} active={activeExample} />
        ) : (
          <ReferenceList query={query} onlyBuiltins={tab === 'functions'} onInsert={onInsert} />
        )}
      </div>
    </aside>
  );
}

function ExampleList({ onLoad, active }: { onLoad(e: Example): void; active: string | null }) {
  return (
    <ul className="py-1" data-testid="example-list">
      {EXAMPLES.map((ex) => (
        <li key={ex.id}>
          <button
            onClick={() => onLoad(ex)}
            className={`group w-full px-3 py-2 text-left transition-colors hover:bg-raise ${active === ex.id ? 'bg-raise' : ''}`}
            data-example={ex.id}
          >
            <div className={`text-[13px] ${active === ex.id ? 'text-cyan' : 'text-ink group-hover:text-cyan'}`}>{ex.title}</div>
            <div className="text-[11px] text-dim">{ex.summary}</div>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ReferenceList({ query, onlyBuiltins, onInsert }: { query: string; onlyBuiltins: boolean; onInsert(text: string): void }) {
  const [open, setOpen] = useState<string | null>(null);
  const entries = useMemo(() => {
    const list = query.trim() ? searchRegistry(query) : [...REGISTRY];
    return list.filter((e) => (onlyBuiltins ? e.category === 'builtin' : e.category !== 'builtin'));
  }, [query, onlyBuiltins]);

  const groups = useMemo(() => {
    if (query.trim()) return [['Results', entries]] as Array<[string, RegistryEntry[]]>;
    const m = new Map<string, RegistryEntry[]>();
    for (const e of entries) {
      const label = CATEGORY_LABELS[e.category] ?? e.category;
      m.set(label, [...(m.get(label) ?? []), e]);
    }
    const order = Object.values(CATEGORY_LABELS);
    return [...m.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [entries, query]);

  if (entries.length === 0) return <p className="p-3 text-[12px] text-dim">No title matches “{query}”.</p>;

  return (
    <div>
      {groups.map(([label, list]) => (
        <section key={label}>
          <h3 className="sticky top-0 z-10 bg-panel/95 px-3 pt-3 pb-1 text-[10px] uppercase tracking-[0.18em] text-faint backdrop-blur">{label}</h3>
          <ul>
            {list.map((e) => (
              <li key={e.id} className="border-l-2 border-transparent hover:border-violet/60">
                <button className="flex w-full items-baseline justify-between gap-2 px-3 py-1.5 text-left" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                  <span className="truncate text-[13px] text-ink">{e.title}</span>
                  <code className="shrink-0 text-[11px] text-dim">{e.equivalent.split(' (')[0]}</code>
                </button>
                {open === e.id && <EntryDetail e={e} onInsert={onInsert} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function EntryDetail({ e, onInsert }: { e: RegistryEntry; onInsert?(text: string): void }) {
  return (
    <div className="space-y-2 px-3 pb-3 text-[12px] leading-relaxed text-dim">
      <p className="text-ink/90">{e.description}</p>
      {e.builtin && (
        <p>
          <code className="text-mint">{e.builtin.signature}</code> → {e.builtin.returns}
        </p>
      )}
      <pre className="overflow-x-auto rounded-sm border border-line bg-void p-2 text-[11.5px] text-ink/90">{e.example}</pre>
      <div className="flex items-center justify-between gap-2">
        <span>
          ♪ {e.release.name}
          {e.release.year ? ` · ${e.release.year}` : ''} ·{' '}
          <a className="text-cyan/90 underline decoration-cyan/30 underline-offset-2 hover:decoration-cyan" href={e.source} target="_blank" rel="noreferrer noopener">
            MuseWiki
          </a>
        </span>
        {onInsert && (
          <button className="rounded-sm border border-line px-2 py-0.5 text-[11px] text-ink hover:border-cyan/60 hover:text-cyan" onClick={() => onInsert(e.builtin ? `${e.title}()` : e.title)}>
            Insert
          </button>
        )}
      </div>
    </div>
  );
}
