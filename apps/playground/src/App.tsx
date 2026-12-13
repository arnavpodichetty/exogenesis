import type { Diagnostic, MuseErrorInfo, PauseInfo, Stats } from '@exogenesis/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor';
import { DocsView } from './components/DocsView';
import { OutputPanel, type RunStatus, type Segment } from './components/OutputPanel';
import { Sidebar } from './components/Sidebar';
import { Wordmark } from './components/Wordmark';
import { DEFAULT_PROGRAM, EXAMPLES, type Example } from './lib/examples';
import { downloadText, loadSaved, readMuseFile, save } from './lib/files';
import { Runner } from './lib/runner';
import { decodeShare, shareUrl } from './lib/share';
import { useResizable } from './lib/useResizable';

const MAX_RENDERED_OUTPUT = 200_000;

const STATUS_LABEL: Record<RunStatus, string> = {
  ready: 'Ready',
  running: 'Running…',
  input: 'Waiting for input',
  paused: 'Paused (The Handler)',
  success: 'Finished',
  halted: 'Blackout',
  error: 'Error',
  stopped: 'Stopped',
};

function initialProgram(): { source: string; notice: { kind: 'info' | 'error'; text: string } | null } {
  const shared = decodeShare(window.location.hash);
  if (shared?.ok) {
    return { source: shared.source, notice: { kind: 'info', text: 'Loaded a shared program. It has not been run. Read it, then press Run.' } };
  }
  const saved = loadSaved();
  const fallback = saved && saved.trim() ? saved : DEFAULT_PROGRAM;
  if (shared && !shared.ok) return { source: fallback, notice: { kind: 'error', text: `${shared.reason} Your previous program was kept.` } };
  return { source: fallback, notice: null };
}

export function App() {
  const initial = useMemo(initialProgram, []);
  const editor = useRef<CodeEditorHandle>(null);
  const sourceRef = useRef(initial.source);
  const [source, setSource] = useState(initial.source);
  const [view, setView] = useState<'ide' | 'docs'>('ide');
  const [segments, setSegments] = useState<Segment[]>([]);
  const [status, setStatus] = useState<RunStatus>('ready');
  const [error, setError] = useState<MuseErrorInfo | null>(null);
  const [errorSource, setErrorSource] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);
  const [inputPrompt, setInputPrompt] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [paused, setPaused] = useState<PauseInfo | null>(null);
  const [notice, setNotice] = useState(initial.notice);
  const [toast, setToast] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [activeExample, setActiveExample] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const sidebar = useResizable(260, 180, 480, 'left');
  const output = useResizable(420, 240, 900, 'right');

  // Output arrives in bursts; batch it into one React update per animation frame.
  const pending = useRef<Segment[]>([]);
  const frame = useRef<number | null>(null);
  const flushSegments = useCallback(() => {
    frame.current = null;
    const batch = pending.current;
    pending.current = [];
    if (batch.length === 0) return;
    setSegments((prev) => {
      const next = [...prev];
      for (const seg of batch) {
        const last = next[next.length - 1];
        if (last && last.kind === 'out' && seg.kind === 'out') next[next.length - 1] = { kind: 'out', text: last.text + seg.text };
        else next.push(seg);
      }
      // Keep the rendered output bounded; the interpreter enforces its own output limit too.
      let total = next.reduce((n, s) => n + s.text.length, 0);
      while (total > MAX_RENDERED_OUTPUT && next.length > 1) total -= next.shift()!.text.length;
      const first = next[0];
      if (first && total > MAX_RENDERED_OUTPUT) next[0] = { ...first, text: '…\n' + first.text.slice(-MAX_RENDERED_OUTPUT) };
      return next;
    });
  }, []);
  const append = useCallback(
    (seg: Segment) => {
      pending.current.push(seg);
      if (frame.current === null) frame.current = requestAnimationFrame(flushSegments);
    },
    [flushSegments],
  );
  const clearSegments = useCallback((initial: Segment[] = []) => {
    pending.current = [];
    setSegments(initial);
  }, []);

  const runner = useMemo(
    () =>
      new Runner({
        output: (text) => append({ kind: 'out', text }),
        trace: (text) => append({ kind: 'trace', text: text + '\n' }),
        inputRequest: (prompt) => {
          setStatus('input');
          setInputPrompt(prompt ?? '');
        },
        paused: (info) => {
          setStatus('paused');
          setPaused(info);
        },
        done: (result) => {
          setStatus(result.status);
          setStats(result.stats);
          setError(result.error ?? null);
          setInputPrompt(null);
          setPaused(null);
          setStartedAt(null);
        },
        stopped: () => {
          setStatus('stopped');
          setInputPrompt(null);
          setPaused(null);
          setStartedAt(null);
          append({ kind: 'system', text: '\n■ Stopped. The execution worker was terminated.\n' });
        },
        crash: (message) => {
          setStatus('error');
          setStartedAt(null);
          append({ kind: 'system', text: `\nThe interpreter crashed: ${message}\n` });
        },
      }),
    [append],
  );
  useEffect(() => () => runner.dispose(), [runner]);

  // Live timer while running.
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(id);
  }, [startedAt]);

  // Autosave.
  useEffect(() => {
    const id = setTimeout(() => save(source), 400);
    return () => clearTimeout(id);
  }, [source]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const start = useCallback(
    (debug: boolean) => {
      const src = sourceRef.current;
      clearSegments();
      setError(null);
      setErrorSource(src);
      setStats(null);
      setPaused(null);
      setInputPrompt(null);
      setStatus('running');
      setStartedAt(performance.now());
      setNow(performance.now());
      runner.start(src, debug ? { breakpoints } : {});
    },
    [runner, breakpoints, clearSegments],
  );
  const run = useCallback(() => start(false), [start]);
  const debug = useCallback(() => start(true), [start]);
  const stop = useCallback(() => runner.stop(), [runner]);

  const onChange = useCallback((value: string) => {
    sourceRef.current = value;
    setSource(value);
  }, []);

  const loadProgram = useCallback((text: string) => {
    editor.current?.setValue(text);
    sourceRef.current = text;
    setSource(text);
    setBreakpoints([]);
  }, []);

  const loadExample = useCallback(
    (ex: Example) => {
      runner.stop();
      loadProgram(ex.source);
      setActiveExample(ex.id);
      clearSegments(ex.sampleInput ? [{ kind: 'system', text: `This example reads input. Try:\n${ex.sampleInput}\n` }] : []);
      setError(null);
      setStatus('ready');
      setView('ide');
    },
    [loadProgram, runner, clearSegments],
  );

  const submitInput = useCallback(
    (value: string | null) => {
      append({ kind: 'input', text: value === null ? '⏎ (end of input)\n' : value + '\n' });
      setInputPrompt(null);
      setStatus('running');
      runner.sendInput(value);
    },
    [append, runner],
  );

  const debugAction = useCallback(
    (action: 'continue' | 'stepOver' | 'stepInto' | 'stepOut' | 'stop') => {
      setPaused(null);
      setStatus('running');
      runner.debug({ action, breakpoints });
    },
    [runner, breakpoints],
  );

  const toggleBreakpoint = useCallback((line: number) => {
    setBreakpoints((b) => (b.includes(line) ? b.filter((x) => x !== line) : [...b, line].sort((x, y) => x - y)));
  }, []);

  const copy = useCallback(async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast(`${what} copied`);
    } catch {
      setToast('Clipboard is not available');
    }
  }, []);

  const share = useCallback(() => {
    const url = shareUrl(sourceRef.current, window.location);
    window.history.replaceState(null, '', url);
    void copy(url, 'Share link');
  }, [copy]);

  const upload = useCallback(
    async (file: File) => {
      const r = await readMuseFile(file);
      if (!r.ok) {
        setNotice({ kind: 'error', text: r.reason });
        return;
      }
      loadProgram(r.source);
      setActiveExample(null);
      setNotice({ kind: 'info', text: `Opened ${r.name}.` });
    },
    [loadProgram],
  );

  const reset = useCallback(() => {
    if (!window.confirm('Replace the editor contents with the starter program? (Ctrl/Cmd+Z can undo this.)')) return;
    loadProgram(DEFAULT_PROGRAM);
    setActiveExample(null);
  }, [loadProgram]);

  // Global shortcuts (the editor handles its own when focused).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) stop();
        else run();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        downloadText('program.exo', sourceRef.current);
      } else if (e.key === 'Escape' && fullscreen) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, stop, fullscreen]);

  useEffect(() => {
    editor.current?.layout();
  }, [fullscreen, view, sidebar.size, output.size]);

  const busy = status === 'running' || status === 'input' || status === 'paused';
  const elapsed = startedAt !== null ? now - startedAt : stats?.elapsedMs;
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.length - errors;

  return (
    <div className="app-shell flex h-dvh flex-col overflow-hidden text-ink">
      <header className="header flex h-11 shrink-0 items-center gap-2 border-b border-line px-2 sm:gap-3 sm:px-3">
        <Wordmark />
        <span className="hidden text-[11px] tracking-[0.12em] text-faint lg:inline">Simulation Theory</span>
        <nav className="flex items-center gap-1 sm:ml-2">
          <select
            className="hdr-btn w-[104px] cursor-pointer appearance-none bg-transparent"
            value=""
            onChange={(e) => {
              const ex = EXAMPLES.find((x) => x.id === e.target.value);
              if (ex) loadExample(ex);
            }}
            aria-label="Load an example program"
            data-testid="example-select"
          >
            <option value="" disabled>
              Examples ▾
            </option>
            {EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
          <button className={`hdr-btn ${view === 'docs' ? 'text-cyan' : ''}`} onClick={() => setView(view === 'docs' ? 'ide' : 'docs')} aria-pressed={view === 'docs'}>
            Docs
          </button>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <button className="hdr-btn hidden md:inline-flex" onClick={() => fileInput.current?.click()} title="Open a .exo file">
            Open
          </button>
          <button className="hdr-btn hidden md:inline-flex" onClick={() => downloadText('program.exo', sourceRef.current)} title="Download as program.exo (Ctrl/Cmd+S)" data-testid="download">
            Save
          </button>
          <button className="hdr-btn hidden md:inline-flex" onClick={share} title="Copy a link that contains this program">
            Share
          </button>
          <button className="hdr-btn hidden lg:inline-flex" onClick={() => void copy(sourceRef.current, 'Program')} title="Copy program source">
            Copy
          </button>
          <button className="hdr-btn hidden lg:inline-flex" onClick={reset} title="Reset to the starter program">
            Reset
          </button>
          <button className="hdr-btn hidden md:inline-flex" onClick={() => setFullscreen((f) => !f)} title="Full-screen editor (Esc to leave)" aria-pressed={fullscreen}>
            {fullscreen ? 'Exit full screen' : 'Full screen'}
          </button>
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
          <button className="hdr-btn hidden sm:inline-flex" onClick={debug} disabled={busy} title="Run with The Handler debugger (stops at breakpoints)">
            Debug
          </button>
          <button className="btn-run" onClick={run} disabled={status === 'paused'} title="Run (Ctrl/Cmd+Enter)" data-testid="run">
            ▶ Run
          </button>
          <button className="btn-stop" onClick={stop} disabled={!busy} title="Stop (Ctrl/Cmd+Shift+Enter)" data-testid="stop">
            ■ Stop
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".exo,.muse,.txt,text/plain"
          className="hidden"
          data-testid="upload"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = '';
          }}
        />
      </header>

      {notice && (
        <div className={`flex items-center gap-3 border-b px-4 py-1.5 text-[12.5px] ${notice.kind === 'error' ? 'border-magenta/40 bg-magenta/10 text-magenta' : 'border-cyan/30 bg-cyan/[0.07] text-cyan'}`} role="status" data-testid="notice">
          <span className="flex-1">{notice.text}</span>
          <button className="text-dim hover:text-ink" onClick={() => setNotice(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      <main className="relative flex min-h-0 flex-1">
        {view === 'docs' && (
          <div className="absolute inset-0 z-20">
            <DocsView
              onOpenInEditor={(code) => {
                loadProgram(code);
                setActiveExample(null);
                setView('ide');
              }}
              onClose={() => setView('ide')}
            />
          </div>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
          {!fullscreen && (
            <>
              <div className="hidden min-h-0 md:block" style={{ width: sidebar.size }}>
                <Sidebar onInsert={(t) => editor.current?.insert(t)} onLoadExample={loadExample} activeExample={activeExample} />
              </div>
              <div className="resizer hidden md:block" onPointerDown={sidebar.onPointerDown} role="separator" aria-orientation="vertical" aria-label="Resize sidebar" />
            </>
          )}
          <div className="editor-wrap relative min-h-[45vh] min-w-0 flex-1 md:min-h-0">
            <CodeEditor
              ref={editor}
              initialValue={initial.source}
              onChange={onChange}
              onRun={run}
              onStop={stop}
              runtimeError={error}
              breakpoints={breakpoints}
              onToggleBreakpoint={toggleBreakpoint}
              pausedLine={paused?.line ?? null}
              onDiagnostics={setDiagnostics}
            />
          </div>
          {!fullscreen && (
            <>
              <div className="resizer hidden md:block" onPointerDown={output.onPointerDown} role="separator" aria-orientation="vertical" aria-label="Resize output" />
              <div className="min-h-[35vh] min-w-0 border-t border-line md:min-h-0 md:w-[var(--panel-w)] md:border-t-0" style={{ '--panel-w': `${output.size}px` } as React.CSSProperties}>
                <OutputPanel
                  segments={segments}
                  error={error}
                  source={errorSource || source}
                  status={status}
                  inputPrompt={inputPrompt}
                  onSubmitInput={submitInput}
                  onJump={(l, c) => editor.current?.revealLine(l, c)}
                  diagnostics={diagnostics}
                  stats={stats}
                  paused={paused}
                  onDebug={debugAction}
                  onClear={() => {
                    clearSegments();
                    setError(null);
                  }}
                  onCopy={() => void copy(segments.map((s) => s.text).join(''), 'Output')}
                />
              </div>
            </>
          )}
        </div>
      </main>

      <footer className="statusbar flex h-7 shrink-0 items-center gap-4 border-t border-line px-3 text-[11.5px]">
        <span className="flex items-center gap-2" data-testid="status">
          <span className={`status-dot status-${status}`} aria-hidden="true" />
          {STATUS_LABEL[status]}
        </span>
        <span className="text-faint">
          {errors > 0 ? <span className="text-magenta">{errors} error{errors > 1 ? 's' : ''}</span> : 'No syntax errors'}
          {warnings > 0 && <span className="ml-2 text-amber">{warnings} warning{warnings > 1 ? 's' : ''}</span>}
        </span>
        <span className="ml-auto tabular-nums text-dim" title="Time Is Running Out (profiler)">
          {elapsed !== undefined ? `${elapsed.toFixed(0)} ms` : '— ms'}
        </span>
        <span className="tabular-nums text-dim" data-testid="instructions">
          {stats ? `${stats.instructions.toLocaleString('en-US')} instructions` : '— instructions'}
        </span>
        <span className="hidden text-faint xl:inline">Unofficial fan project · not affiliated with Muse</span>
      </footer>

      {toast && (
        <div className="toast fixed bottom-10 left-1/2 z-50 -translate-x-1/2 border border-cyan/40 bg-panel px-4 py-2 text-[12.5px] text-cyan shadow-lg" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
