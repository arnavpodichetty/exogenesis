import { codeFrame, type Diagnostic, type MuseErrorInfo, type PauseInfo, type Stats } from '@exogenesis/core';
import { useEffect, useRef, useState } from 'react';

export type Segment = { kind: 'out' | 'trace' | 'input' | 'system'; text: string };

export type RunStatus = 'ready' | 'running' | 'input' | 'paused' | 'success' | 'halted' | 'error' | 'stopped';

interface Props {
  segments: Segment[];
  error: MuseErrorInfo | null;
  source: string;
  status: RunStatus;
  inputPrompt: string | null;
  onSubmitInput(value: string | null): void;
  onJump(line: number, column: number): void;
  diagnostics: Diagnostic[];
  stats: Stats | null;
  paused: PauseInfo | null;
  onDebug(action: 'continue' | 'stepOver' | 'stepInto' | 'stepOut' | 'stop'): void;
  onClear(): void;
  onCopy(): void;
}

type Tab = 'output' | 'problems' | 'profile' | 'debugger';

export function OutputPanel(p: Props) {
  const [tab, setTab] = useState<Tab>('output');
  const scroller = useRef<HTMLDivElement>(null);
  const warnings = p.diagnostics.length;

  useEffect(() => {
    if (p.paused) setTab('debugger');
  }, [p.paused]);
  useEffect(() => {
    if (p.status === 'running' && tab === 'debugger' && !p.paused) setTab('output');
  }, [p.status, p.paused, tab]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.segments, p.error, p.inputPrompt]);

  const tabs: Array<[Tab, string]> = [
    ['output', 'Output'],
    ['problems', `Problems${warnings ? ` · ${warnings}` : ''}`],
    ['profile', 'Profile'],
    ['debugger', 'Handler'],
  ];

  return (
    <section className="flex h-full min-w-0 flex-col bg-panel" aria-label="Program output">
      <div className="flex items-center border-b border-line">
        <div className="flex min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-[11px] uppercase tracking-[0.12em]" role="tablist">
          {tabs.map(([t, label]) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`px-3 py-2 transition-colors ${tab === t ? 'text-cyan border-b border-cyan -mb-px' : 'text-dim hover:text-ink'} ${t === 'debugger' && p.paused ? 'text-magenta' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'output' && (
          <div className="flex shrink-0 gap-1 pr-2">
            <button className="btn-ghost" onClick={p.onCopy} title="Copy output">
              Copy
            </button>
            <button className="btn-ghost" onClick={p.onClear} title="Clear output">
              Clear
            </button>
          </div>
        )}
      </div>

      {tab === 'output' && (
        <div ref={scroller} className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[13px] leading-[1.55]" data-testid="output">
          {p.segments.length === 0 && !p.error && p.status === 'ready' && (
            <p className="text-faint">Press Run (Ctrl/Cmd + Enter) to hear your program.</p>
          )}
          <pre className="whitespace-pre-wrap break-words">
            {p.segments.map((s, i) => (
              <span key={i} className={s.kind === 'out' ? 'text-ink' : s.kind === 'input' ? 'text-cyan' : s.kind === 'trace' ? 'text-mint/80' : 'text-faint italic'}>
                {s.text}
              </span>
            ))}
          </pre>
          {p.inputPrompt !== null && <InputLine onSubmit={p.onSubmitInput} />}
          {p.error && <ErrorCard error={p.error} source={p.source} onJump={p.onJump} />}
        </div>
      )}

      {tab === 'problems' && <Problems diagnostics={p.diagnostics} source={p.source} onJump={p.onJump} />}
      {tab === 'profile' && <Profile stats={p.stats} />}
      {tab === 'debugger' && <Debugger paused={p.paused} onDebug={p.onDebug} onJump={p.onJump} />}
    </section>
  );
}

function InputLine({ onSubmit }: { onSubmit(v: string | null): void }) {
  const [value, setValue] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <form
      className="mt-1 flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(value);
        setValue('');
      }}
    >
      <span className="text-cyan">›</span>
      <input
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="flex-1 border-b border-cyan/40 bg-transparent py-0.5 text-cyan caret-cyan focus:border-cyan focus:outline-none"
        aria-label="Program input (Screenager)"
        data-testid="program-input"
        placeholder="Type input and press Enter"
      />
      <button type="button" className="btn-ghost" onClick={() => onSubmit(null)} title="Send end of input (Screenager returns The Void)">
        EOF
      </button>
    </form>
  );
}

export function ErrorCard({ error, source, onJump }: { error: MuseErrorInfo; source: string; onJump(line: number, col: number): void }) {
  const frame = error.span ? codeFrame(source, error.span) : '';
  return (
    <div className="error-card mt-3 border-l-2 border-magenta bg-magenta/[0.06] p-3" role="alert" data-testid="error-card">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-semibold text-magenta">{error.title}</span>
        <span className="text-[11px] uppercase tracking-[0.14em] text-dim">{error.name}</span>
        <span className="text-[11px] text-faint">{error.code}</span>
      </div>
      {error.span && (
        <button className="mt-1 text-[12px] text-cyan/90 hover:underline" onClick={() => onJump(error.span!.line, error.span!.column)}>
          Line {error.span.line}, Column {error.span.column}
        </button>
      )}
      <p className="mt-1 text-ink">{error.message}</p>
      {frame && <pre className="mt-2 overflow-x-auto text-[12px] text-dim">{frame}</pre>}
      {error.hint && <p className="mt-2 text-[12.5px] text-violet">{error.hint}</p>}
      {error.stack.length > 0 && (
        <div className="mt-2 text-[12px] text-dim">
          <div className="text-[10px] uppercase tracking-[0.16em] text-faint">Call stack</div>
          {[...error.stack].reverse().map((f, i) => (
            <button key={i} className="block hover:text-cyan" onClick={() => onJump(f.line, f.column)}>
              at {f.name} (line {f.line})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Problems({ diagnostics, source, onJump }: { diagnostics: Diagnostic[]; source: string; onJump(l: number, c: number): void }) {
  if (diagnostics.length === 0) return <p className="p-3 text-[13px] text-faint">No problems detected. The syntax checks out.</p>;
  return (
    <ul className="min-h-0 flex-1 overflow-auto p-2 text-[13px]" data-testid="problems">
      {diagnostics.map((d, i) => (
        <li key={i} className="mb-2">
          <button className="w-full text-left" onClick={() => onJump(d.span.line, d.span.column)}>
            <span className={d.severity === 'error' ? 'text-magenta' : 'text-amber'}>{d.title}</span>
            <span className="ml-2 text-[11px] text-faint">
              {d.name} · line {d.span.line}
            </span>
            <div className="text-ink/90">{d.message}</div>
            {d.hint && <div className="text-[12px] text-violet">{d.hint}</div>}
          </button>
          <pre className="mt-1 overflow-x-auto text-[11.5px] text-dim">{codeFrame(source, d.span)}</pre>
        </li>
      ))}
    </ul>
  );
}

function Profile({ stats }: { stats: Stats | null }) {
  if (!stats) return <p className="p-3 text-[13px] text-faint">Run a program to see its profile (Time Is Running Out).</p>;
  const calls = Object.entries(stats.calls).sort((a, b) => b[1] - a[1]);
  return (
    <div className="min-h-0 flex-1 overflow-auto p-3 text-[13px]" data-testid="profile">
      <h3 className="mb-2 text-[10px] uppercase tracking-[0.18em] text-faint">Time Is Running Out · profile</h3>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
        <dt className="text-dim">Execution time</dt>
        <dd>{stats.elapsedMs.toFixed(1)} ms</dd>
        <dt className="text-dim">Instructions</dt>
        <dd>{stats.instructions.toLocaleString('en-US')}</dd>
        <dt className="text-dim">Deepest call</dt>
        <dd>{stats.maxDepth}</dd>
      </dl>
      {calls.length > 0 && (
        <table className="mt-4 w-full text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.16em] text-faint">
              <th className="py-1 font-normal">Function</th>
              <th className="py-1 text-right font-normal">Calls</th>
            </tr>
          </thead>
          <tbody>
            {calls.map(([name, n]) => (
              <tr key={name} className="border-t border-line">
                <td className="py-1">{name}</td>
                <td className="py-1 text-right tabular-nums">{n.toLocaleString('en-US')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Debugger({ paused, onDebug, onJump }: { paused: PauseInfo | null; onDebug: Props['onDebug']; onJump(l: number, c: number): void }) {
  if (!paused) {
    return (
      <div className="p-3 text-[13px] text-faint">
        <p>The Handler is the Exogenesis debugger.</p>
        <p className="mt-2">Click the gutter left of a line number (or press F9) to set a breakpoint, then press Debug.</p>
      </div>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto p-3 text-[13px]" data-testid="debugger">
      <div className="mb-3 flex flex-wrap gap-1">
        <button className="btn-primary" onClick={() => onDebug('continue')}>
          Continue
        </button>
        <button className="btn-ghost" onClick={() => onDebug('stepOver')}>
          Step over
        </button>
        <button className="btn-ghost" onClick={() => onDebug('stepInto')}>
          Step into
        </button>
        <button className="btn-ghost" onClick={() => onDebug('stepOut')}>
          Step out
        </button>
        <button className="btn-ghost text-magenta" onClick={() => onDebug('stop')}>
          Stop
        </button>
      </div>
      <p className="mb-3 text-dim">
        Paused at <button className="text-cyan hover:underline" onClick={() => onJump(paused.line, paused.column)}>line {paused.line}</button> ({paused.reason})
      </p>
      <h4 className="text-[10px] uppercase tracking-[0.18em] text-faint">Call stack</h4>
      <ul className="mb-3">
        {[...paused.callStack].reverse().map((f, i) => (
          <li key={i}>
            {f.name} <span className="text-faint">called at line {f.line}</span>
          </li>
        ))}
        <li className="text-faint">program</li>
      </ul>
      <h4 className="text-[10px] uppercase tracking-[0.18em] text-faint">Variables</h4>
      {paused.scopes.map((s, i) => (
        <div key={i} className="mt-1">
          <div className="text-[11px] text-violet">{s.label}</div>
          {s.variables.length === 0 ? (
            <div className="pl-3 text-faint">(empty)</div>
          ) : (
            s.variables.map((v) => (
              <div key={v.name} className="flex gap-2 pl-3">
                <span className="text-ink">{v.name}</span>
                <span className="text-faint">{v.constant ? 'const' : v.type}</span>
                <span className="truncate text-mint">{v.value}</span>
              </div>
            ))
          )}
        </div>
      ))}
    </div>
  );
}
