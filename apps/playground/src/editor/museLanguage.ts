import { REGISTRY, type RegistryEntry, tokenize } from '@exogenesis/core';
import type * as Monaco from 'monaco-editor';

export const LANGUAGE_ID = 'exogenesis';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Regex source matching a title: flexible whitespace, curly or straight apostrophes. */
const titlePattern = (title: string) =>
  title
    .split(/\s+/)
    .map((w) => escapeRe(w).replace(/'/g, "['’]"))
    .join('[ \\t]+');

function alternation(entries: RegistryEntry[]): RegExp {
  const titles = entries.flatMap((e) => [e.title, ...(e.aliases ?? [])]).sort((a, b) => b.length - a.length);
  return new RegExp(`(?:${titles.map(titlePattern).join('|')})(?![A-Za-z0-9_])`);
}

const by = (pred: (e: RegistryEntry) => boolean) => REGISTRY.filter(pred);

/** Token class for each registry category (drives syntax colours). */
const GROUPS: Array<[string, RegistryEntry[]]> = [
  ['keyword.control', by((e) => e.category === 'control-flow' || e.category === 'structure' || e.id === 'SHOWBIZ' || e.id === 'SURVIVAL' || e.id === 'PLUG_IN_BABY')],
  ['keyword.declaration', by((e) => e.category === 'declaration' || e.category === 'reserved' || e.id === 'ALGORITHM' || ['CITIZEN_ERASED', 'UPRISING', 'FALLING_DOWN'].includes(e.id))],
  ['keyword.exception', by((e) => e.category === 'exception')],
  ['operator', by((e) => e.category === 'operator')],
  ['constant.language', by((e) => e.category === 'literal')],
  ['support.function', by((e) => e.category === 'builtin')],
];

export function monarchLanguage(): Monaco.languages.IMonarchLanguage {
  return {
    ignoreCase: true,
    defaultToken: '',
    tokenizer: {
      root: [
        [/The[ \t]+Small[ \t]+Print(?![A-Za-z0-9_]).*$/, 'comment'],
        [/"/, { token: 'string.quote', next: '@string' }],
        ...GROUPS.map(([token, entries]) => [alternation(entries), token] as Monaco.languages.IMonarchLanguageRule),
        [/\d+(\.\d+)?/, 'number'],
        [/[A-Za-z_][A-Za-z0-9_]*/, 'identifier'],
        [/[()[\]]/, '@brackets'],
        [/,/, 'delimiter'],
        [/[ \t]+/, 'white'],
        [/[^\sA-Za-z0-9_"(),[\]]+/, 'invalid'],
      ],
      string: [
        [/[^\\"]+/, 'string'],
        [/\\(n|t|r|"|\\|0|u\{[0-9A-Fa-f]{1,6}\})/, 'string.escape'],
        [/\\./, 'string.escape.invalid'],
        [/"/, { token: 'string.quote', next: '@pop' }],
        [/$/, { token: 'string.invalid', next: '@pop' }],
      ],
    },
  };
}

const BLOCK_SNIPPETS: Record<string, string> = {
  RESISTANCE: 'Resistance ${1:condition}\n\t$0\nTake a Bow',
  UNNATURAL_SELECTION: 'Unnatural Selection ${1:condition}\n\t$0',
  DEFECTOR: 'Defector\n\t$0',
  HYSTERIA: 'Hysteria ${1:condition}\n\t$0\nTake a Bow',
  ENDLESSLY: 'Endlessly\n\t$0\nTake a Bow',
  TIME_IS_RUNNING_OUT: 'Time Is Running Out ${1:i} Follow Me ${2:1}, ${3:10}\n\t$0\nTake a Bow',
  ALGORITHM: 'Algorithm ${1:name}(${2:params})\n\t$0\nTake a Bow',
  SAVE_ME: 'Save Me\n\t$1\nMercy ${2:error}\n\t$0\nTake a Bow',
  NEW_BORN: 'New Born ${1:name} Follow Me ${0:value}',
  BIG_FREEZE: 'Big Freeze ${1:name} Follow Me ${0:value}',
  THE_GLOBALIST: 'The Globalist ${1:name} Follow Me ${0:value}',
};

export function hoverMarkdown(e: RegistryEntry): string {
  const release = `${e.release.name}${e.release.year ? ` (${e.release.year})` : ''} · ${e.release.kind}`;
  const parts = [
    `**${e.title}** — \`${e.equivalent}\``,
    e.description,
    '```exogenesis\n' + e.example + '\n```',
    `♪ ${release}  \n[MuseWiki](${e.source})`,
  ];
  if (e.builtin) parts.splice(1, 0, `\`${e.builtin.signature}\` → ${e.builtin.returns}`);
  return parts.join('\n\n');
}

let registered = false;

export function registerExogenesis(monaco: typeof Monaco): void {
  if (registered) return;
  registered = true;
  monaco.languages.register({ id: LANGUAGE_ID, extensions: ['.exo'], aliases: ['Exogenesis', 'exo'] });
  monaco.languages.setMonarchTokensProvider(LANGUAGE_ID, monarchLanguage());
  monaco.languages.setLanguageConfiguration(LANGUAGE_ID, {
    comments: { lineComment: 'The Small Print' },
    brackets: [
      ['(', ')'],
      ['[', ']'],
    ],
    autoClosingPairs: [
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '"', close: '"', notIn: ['string'] },
    ],
    surroundingPairs: [
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '"', close: '"' },
    ],
    wordPattern: /[A-Za-z_][A-Za-z0-9_]*|\d+(\.\d+)?/,
    indentationRules: {
      increaseIndentPattern: /^\s*(Resistance|Unnatural\s+Selection|Defector|Hysteria|Endlessly|Time\s+Is\s+Running\s+Out|Algorithm|Save\s+Me|Mercy|Aftermath)\b.*$|.*\bAlgorithm\s*\([^)]*\)\s*$/i,
      decreaseIndentPattern: /^\s*(Take\s+a\s+Bow|Unnatural\s+Selection|Defector|Mercy|Aftermath)\b/i,
    },
    onEnterRules: [],
    folding: {
      markers: {
        start: /^\s*(Resistance|Hysteria|Endlessly|Time\s+Is\s+Running\s+Out|Algorithm|Save\s+Me)\b/i,
        end: /^\s*Take\s+a\s+Bow\b/i,
      },
    },
  });

  monaco.languages.registerCompletionItemProvider(LANGUAGE_ID, {
    triggerCharacters: [' '],
    provideCompletionItems(model, position) {
      const linePrefix = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const lower = linePrefix.toLowerCase();
      // Word-start offsets in the line prefix (candidates for a multi-word match).
      const starts: number[] = [];
      for (let i = 0; i < linePrefix.length; i++) {
        if (/[A-Za-z]/.test(linePrefix[i]!) && (i === 0 || !/[A-Za-z0-9_]/.test(linePrefix[i - 1]!))) starts.push(i);
      }
      if (linePrefix.length === 0 || /\s$/.test(linePrefix)) starts.push(linePrefix.length);
      // Do not complete inside strings or comments.
      const quotes = (linePrefix.match(/"/g) ?? []).length;
      if (quotes % 2 === 1 || /The\s+Small\s+Print/i.test(linePrefix)) return { suggestions: [] };

      const suggestions: Monaco.languages.CompletionItem[] = [];
      for (const e of REGISTRY) {
        const title = e.title.toLowerCase();
        // Longest typed suffix that is a prefix of this title.
        const start = starts.find((s) => {
          const typed = lower.slice(s).replace(/\s+/g, ' ');
          return typed.length > 0 ? title.startsWith(typed) : true;
        });
        if (start === undefined) continue;
        const typed = linePrefix.slice(start);
        const snippet = BLOCK_SNIPPETS[e.id] && start === linePrefix.length - typed.length && /^\s*$/.test(linePrefix.slice(0, start));
        const insert = snippet ? BLOCK_SNIPPETS[e.id]! : e.builtin ? `${e.title}($0)` : e.title;
        suggestions.push({
          label: { label: e.title, description: e.equivalent },
          kind:
            e.category === 'builtin'
              ? monaco.languages.CompletionItemKind.Function
              : e.category === 'operator'
                ? monaco.languages.CompletionItemKind.Operator
                : e.category === 'literal'
                  ? monaco.languages.CompletionItemKind.Constant
                  : monaco.languages.CompletionItemKind.Keyword,
          detail: e.equivalent,
          documentation: { value: hoverMarkdown(e) },
          insertText: insert,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          filterText: typed.length ? linePrefix.slice(start, start + typed.length) + e.title.slice(typed.length) : e.title,
          sortText: (typed.length ? '0' : '1') + e.title,
          range: new monaco.Range(position.lineNumber, start + 1, position.lineNumber, position.column),
        });
      }
      // Identifiers already used in the document.
      const seen = new Set<string>();
      try {
        for (const t of tokenize(model.getValue())) if (t.type === 'identifier') seen.add(t.value);
      } catch {
        /* incomplete code: skip */
      }
      const wordStart = model.getWordUntilPosition(position);
      for (const name of seen) {
        suggestions.push({
          label: name,
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: name,
          sortText: '2' + name,
          range: new monaco.Range(position.lineNumber, wordStart.startColumn, position.lineNumber, wordStart.endColumn),
        });
      }
      return { suggestions };
    },
  });

  monaco.languages.registerHoverProvider(LANGUAGE_ID, {
    provideHover(model, position) {
      const line = model.getLineContent(position.lineNumber);
      let tokens;
      try {
        tokens = tokenize(line, { comments: true });
      } catch {
        return null;
      }
      const t = tokens.find((tk) => tk.type === 'keyword' && tk.span.column <= position.column && position.column < tk.span.endColumn);
      if (!t) return null;
      const e = REGISTRY.find((x) => x.id === t.value)!;
      return {
        range: new monaco.Range(position.lineNumber, t.span.column, position.lineNumber, t.span.endColumn),
        contents: [{ value: hoverMarkdown(e), isTrusted: false }],
      };
    },
  });

  monaco.editor.defineTheme('simulation-theory', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword.control', foreground: '3EE8FF', fontStyle: 'bold' },
      { token: 'keyword.declaration', foreground: 'B18CFF', fontStyle: 'bold' },
      { token: 'keyword.exception', foreground: 'FF5E8A', fontStyle: 'bold' },
      { token: 'operator', foreground: 'FF4FB0' },
      { token: 'constant.language', foreground: 'FFB86B' },
      { token: 'support.function', foreground: '7CF2C8' },
      { token: 'comment', foreground: '6B6F86', fontStyle: 'italic' },
      { token: 'string', foreground: 'E6DB8A' },
      { token: 'string.quote', foreground: 'E6DB8A' },
      { token: 'string.escape', foreground: 'FFB86B' },
      { token: 'number', foreground: 'FFB86B' },
      { token: 'identifier', foreground: 'E8E8F2' },
      { token: 'invalid', foreground: 'FF3B3B', fontStyle: 'underline' },
    ],
    colors: {
      'editor.background': '#0A0A11',
      'editor.foreground': '#E8E8F2',
      'editorLineNumber.foreground': '#3A3D55',
      'editorLineNumber.activeForeground': '#3EE8FF',
      'editor.lineHighlightBackground': '#12121D',
      'editor.selectionBackground': '#3B2C6680',
      'editorCursor.foreground': '#3EE8FF',
      'editorIndentGuide.background1': '#1B1B2A',
      'editorBracketMatch.border': '#FF4FB0',
      'editorBracketMatch.background': '#FF4FB022',
      'editorGutter.background': '#0A0A11',
      'editorWidget.background': '#11111B',
      'editorWidget.border': '#2A2A40',
      'editorSuggestWidget.background': '#11111B',
      'editorSuggestWidget.selectedBackground': '#24203D',
      'editorHoverWidget.background': '#11111B',
      'editorHoverWidget.border': '#2A2A40',
      'scrollbarSlider.background': '#2A2A4066',
    },
  });
}
