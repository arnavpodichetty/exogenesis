import { BRANDING, ERROR_THEMES, REGISTRY, VERIFICATION, searchRegistry } from '@exogenesis/core';
import { Marked } from 'marked';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EntryDetail } from './Sidebar';

const files = import.meta.glob('../../../../docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Page order for The 2nd Law. */
const ORDER = ['introduction', 'language', 'stdlib', 'examples', 'cheatsheet', 'grammar', 'architecture', 'security'];

interface Section {
  page: string;
  id: string;
  title: string;
  markdown: string;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function sections(): Section[] {
  const out: Section[] = [];
  const pages = Object.entries(files)
    .map(([p, text]) => [p.split('/').pop()!.replace(/\.md$/, ''), text] as const)
    .filter(([name]) => ORDER.includes(name))
    .sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  for (const [page, text] of pages) {
    // Split on level-2 headings; the level-1 heading names the page.
    const parts = text.split(/^## /m);
    const intro = parts.shift() ?? '';
    const pageTitle = /^# (.+)$/m.exec(intro)?.[1] ?? page;
    const introBody = intro.replace(/^# .+$/m, '').trim();
    if (introBody) out.push({ page: pageTitle, id: slug(pageTitle), title: pageTitle, markdown: introBody });
    for (const part of parts) {
      const [heading, ...body] = part.split('\n');
      out.push({ page: pageTitle, id: slug(`${pageTitle}-${heading}`), title: heading!.trim(), markdown: body.join('\n') });
    }
  }
  return out;
}

interface Props {
  onOpenInEditor(code: string): void;
  onClose(): void;
}

export function DocsView({ onOpenInEditor, onClose }: Props) {
  const all = useMemo(sections, []);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>(all[0]?.id ?? '');
  const main = useRef<HTMLDivElement>(null);
  const codeBlocks = useRef<string[]>([]);

  const marked = useMemo(() => {
    const m = new Marked({ gfm: true });
    m.use({
      renderer: {
        code({ text, lang }) {
          const idx = codeBlocks.current.push(text) - 1;
          const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const label = lang === 'output' ? '<div class="doc-code-label">Output</div>' : '';
          const button = lang === 'exo' ? `<button class="doc-try" data-code="${idx}">Open in editor</button>` : '';
          return `<div class="doc-code ${lang === 'output' ? 'is-output' : ''}">${label}${button}<pre><code>${escaped}</code></pre></div>`;
        },
      },
    });
    return m;
  }, []);

  const q = query.trim().toLowerCase();
  const keywordHits = q ? searchRegistry(q).slice(0, 6) : [];
  const visible = q ? all.filter((s) => s.title.toLowerCase().includes(q) || s.markdown.toLowerCase().includes(q)) : all;
  const showReference = !q || keywordHits.length > 0;

  codeBlocks.current = [];
  const rendered = visible.map((s) => ({ ...s, html: marked.parse(s.markdown) as string }));

  useEffect(() => {
    const el = main.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest('button.doc-try') as HTMLButtonElement | null;
      if (btn) onOpenInEditor(codeBlocks.current[Number(btn.dataset.code)] ?? '');
    };
    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [onOpenInEditor]);

  const pages = [...new Set(all.map((s) => s.page))];

  return (
    <div className="flex h-full min-h-0 bg-void" data-testid="docs">
      <nav className="hidden w-64 shrink-0 overflow-y-auto border-r border-line bg-panel p-3 md:block" aria-label="Documentation contents">
        <div className="mb-3 text-[10px] uppercase tracking-[0.2em] text-faint">The 2nd Law</div>
        {pages.map((p) => (
          <div key={p} className="mb-3">
            <div className="mb-1 text-[12px] font-semibold text-ink">{p}</div>
            {all
              .filter((s) => s.page === p && s.title !== p)
              .map((s) => (
                <a key={s.id} href={`#doc-${s.id}`} onClick={() => setActive(s.id)} className={`block py-0.5 pl-2 text-[12px] ${active === s.id ? 'text-cyan' : 'text-dim hover:text-ink'}`}>
                  {s.title}
                </a>
              ))}
          </div>
        ))}
        <a href="#doc-muse-reference-index" className="block text-[12px] font-semibold text-ink hover:text-cyan">
          Muse reference index
        </a>
      </nav>
      <div ref={main} className="min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-void/90 px-6 py-3 backdrop-blur">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Search the docs: a Muse title or a concept ("while", "Hysteria", "closure")'
            className="flex-1 rounded-sm border border-line bg-panel px-3 py-2 text-[13px] text-ink placeholder:text-faint focus:border-cyan/60 focus:outline-none"
            aria-label="Search documentation"
            data-testid="docs-search"
          />
          <button className="btn-ghost" onClick={onClose}>
            Back to editor
          </button>
        </div>
        <article className="doc mx-auto max-w-3xl px-6 py-8">
          {keywordHits.length > 0 && (
            <section className="mb-10" data-testid="docs-keyword-hits">
              <h2>Keywords matching “{query}”</h2>
              {keywordHits.map((e) => (
                <div key={e.id} className="mb-2 border-l-2 border-violet/50 bg-panel/60 pt-2">
                  <div className="px-3 text-[15px] text-cyan">
                    {e.title} <span className="text-[12px] text-dim">· {e.equivalent}</span>
                  </div>
                  <EntryDetail e={e} />
                </div>
              ))}
            </section>
          )}
          {rendered.map((s) => (
            <section key={s.id} id={`doc-${s.id}`} className="mb-10">
              {s.title === s.page ? <h1>{s.title}</h1> : <h2>{s.title}</h2>}
              <div dangerouslySetInnerHTML={{ __html: s.html }} />
            </section>
          ))}
          {showReference && <ReferenceIndex />}
          {q && rendered.length === 0 && keywordHits.length === 0 && <p className="text-dim">Nothing in The 2nd Law matches “{query}”.</p>}
        </article>
      </div>
    </div>
  );
}

/** Generated from the central registry: every title, its meaning and its source. */
function ReferenceIndex() {
  const sorted = [...REGISTRY].sort((a, b) => a.title.localeCompare(b.title));
  return (
    <section id="doc-muse-reference-index" className="mb-10">
      <h1>Muse reference index</h1>
      <p>
        Every reserved title in Exogenesis, generated from the central keyword registry. Titles were checked on MuseWiki on {VERIFICATION.checkedOn}{' '}
        against the Song anthology and Discography pages.
      </p>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Muse title</th>
              <th>Programming equivalent</th>
              <th>Release</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((e) => (
              <tr key={e.id}>
                <td className="text-cyan">{e.title}</td>
                <td>{e.equivalent}</td>
                <td>
                  {e.release.name}
                  {e.release.year ? ` (${e.release.year})` : ''}
                </td>
                <td>
                  <a href={e.source} target="_blank" rel="noreferrer noopener">
                    MuseWiki
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Error titles</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Error</th>
              <th>Code</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {ERROR_THEMES.map((t) => (
              <tr key={t.code}>
                <td className="text-magenta">{t.title}</td>
                <td>{t.name}</td>
                <td>
                  <code>{t.code}</code>
                </td>
                <td>
                  <a href={t.source} target="_blank" rel="noreferrer noopener">
                    MuseWiki
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Project names</h2>
      <ul>
        {BRANDING.map((b) => (
          <li key={b.component}>
            {b.component}: <span className="text-cyan">{b.title}</span> ({b.release.name})
          </li>
        ))}
      </ul>
      <h2>Titles that were rejected</h2>
      <ul>
        {VERIFICATION.rejected.map((r) => (
          <li key={r.title}>
            <strong>{r.title}</strong>: {r.reason}
          </li>
        ))}
      </ul>
    </section>
  );
}
