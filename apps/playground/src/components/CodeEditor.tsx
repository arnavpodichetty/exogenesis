import { check, type Diagnostic, type MuseErrorInfo, type Span } from '@exogenesis/core';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { monaco } from '../editor/monaco';
import { LANGUAGE_ID } from '../editor/museLanguage';

export interface CodeEditorHandle {
  setValue(text: string): void;
  getValue(): string;
  insert(text: string): void;
  revealLine(line: number, column?: number): void;
  focus(): void;
  layout(): void;
}

interface Props {
  initialValue: string;
  onChange(value: string): void;
  onRun(): void;
  onStop(): void;
  runtimeError: MuseErrorInfo | null;
  breakpoints: number[];
  onToggleBreakpoint(line: number): void;
  pausedLine: number | null;
  onDiagnostics(d: Diagnostic[]): void;
}

const toRange = (s: Span) => new monaco.Range(s.line, s.column, s.endLine, Math.max(s.endColumn, s.column + 1));

export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const bpDecorations = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const pauseDecorations = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

  useImperativeHandle(ref, () => ({
    setValue(text) {
      const ed = editorRef.current;
      const model = ed?.getModel();
      if (!ed || !model) return;
      // Push as an edit so Ctrl/Cmd+Z can bring the previous program back.
      ed.pushUndoStop();
      model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
      ed.pushUndoStop();
      ed.setPosition({ lineNumber: 1, column: 1 });
      ed.revealLine(1);
    },
    getValue() {
      return editorRef.current?.getValue() ?? '';
    },
    insert(text) {
      const ed = editorRef.current;
      const sel = ed?.getSelection();
      if (!ed || !sel) return;
      ed.executeEdits('reference', [{ range: sel, text, forceMoveMarkers: true }]);
      ed.focus();
    },
    revealLine(line, column = 1) {
      const ed = editorRef.current;
      if (!ed) return;
      ed.revealLineInCenter(line);
      ed.setPosition({ lineNumber: line, column });
      ed.focus();
    },
    focus() {
      editorRef.current?.focus();
    },
    layout() {
      editorRef.current?.layout();
    },
  }));

  // Create the editor once.
  useEffect(() => {
    if (!host.current) return;
    const model = monaco.editor.createModel(propsRef.current.initialValue, LANGUAGE_ID, monaco.Uri.parse('inmemory://program.exo'));
    const ed = monaco.editor.create(host.current, {
      model,
      theme: 'simulation-theory',
      fontFamily: "'JetBrains Mono', 'Fira Code', 'SF Mono', Menlo, Consolas, ui-monospace, monospace",
      fontSize: 14,
      lineHeight: 22,
      fontLigatures: true,
      minimap: { enabled: false },
      automaticLayout: true,
      tabSize: 4,
      insertSpaces: true,
      glyphMargin: true,
      lineNumbersMinChars: 3,
      renderLineHighlight: 'all',
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      bracketPairColorization: { enabled: true },
      matchBrackets: 'always',
      autoIndent: 'full',
      folding: true,
      wordBasedSuggestions: 'off',
      quickSuggestions: { other: true, comments: false, strings: false },
      suggest: { showWords: false, preview: true },
      padding: { top: 12, bottom: 12 },
      fixedOverflowWidgets: true,
      ariaLabel: 'Exogenesis program editor',
    });
    editorRef.current = ed;
    bpDecorations.current = ed.createDecorationsCollection();
    pauseDecorations.current = ed.createDecorationsCollection();

    const lint = () => {
      const result = check(model.getValue());
      monaco.editor.setModelMarkers(
        model,
        'exogenesis',
        result.diagnostics.map((d) => ({
          severity: d.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
          message: `${d.title} (${d.name})\n${d.message}${d.hint ? `\n${d.hint}` : ''}`,
          ...toRangeFields(d.span),
        })),
      );
      propsRef.current.onDiagnostics(result.diagnostics);
    };
    let lintTimer: ReturnType<typeof setTimeout> | undefined;
    lint();
    const sub = model.onDidChangeContent(() => {
      propsRef.current.onChange(model.getValue());
      monaco.editor.setModelMarkers(model, 'exogenesis-runtime', []);
      clearTimeout(lintTimer);
      lintTimer = setTimeout(lint, 250);
    });

    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => propsRef.current.onRun());
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => propsRef.current.onStop());
    ed.addCommand(monaco.KeyCode.F9, () => {
      const pos = ed.getPosition();
      if (pos) propsRef.current.onToggleBreakpoint(pos.lineNumber);
    });

    ed.onMouseDown((e) => {
      if (e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN || e.target.type === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS) {
        const line = e.target.position?.lineNumber;
        if (line && e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) propsRef.current.onToggleBreakpoint(line);
      }
    });

    return () => {
      clearTimeout(lintTimer);
      sub.dispose();
      ed.dispose();
      model.dispose();
      editorRef.current = null;
    };
  }, []);

  // Runtime error marker.
  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    const err = props.runtimeError;
    monaco.editor.setModelMarkers(
      model,
      'exogenesis-runtime',
      err?.span
        ? [
            {
              severity: monaco.MarkerSeverity.Error,
              message: `${err.title} (${err.name})\n${err.message}${err.hint ? `\n${err.hint}` : ''}`,
              ...toRangeFields(err.span),
            },
          ]
        : [],
    );
  }, [props.runtimeError]);

  // Breakpoint glyphs.
  useEffect(() => {
    bpDecorations.current?.set(
      props.breakpoints.map((line) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: false, glyphMarginClassName: 'muse-breakpoint', glyphMarginHoverMessage: { value: 'Breakpoint (The Handler)' }, stickiness: 1 },
      })),
    );
  }, [props.breakpoints]);

  // Current debugger line.
  useEffect(() => {
    const line = props.pausedLine;
    pauseDecorations.current?.set(
      line
        ? [{ range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: 'muse-paused-line', glyphMarginClassName: 'muse-paused-glyph' } }]
        : [],
    );
    if (line) editorRef.current?.revealLineInCenterIfOutsideViewport(line);
  }, [props.pausedLine]);

  return <div ref={host} className="h-full w-full" data-testid="editor" />;
});

function toRangeFields(s: Span) {
  const r = toRange(s);
  return { startLineNumber: r.startLineNumber, startColumn: r.startColumn, endLineNumber: r.endLineNumber, endColumn: r.endColumn };
}
