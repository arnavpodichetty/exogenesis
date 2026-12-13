/** The Showbiz example collection, bundled from the repository's examples/ folder. */
const sources = import.meta.glob('../../../../examples/*.exo', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const inputs = import.meta.glob('../../../../examples/*.input', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface Example {
  id: string;
  title: string;
  summary: string;
  source: string;
  /** Suggested input lines for interactive examples. */
  sampleInput?: string;
}

const META: Record<string, { title: string; summary: string; order: number }> = {
  'hello-world': { title: 'Hello World', summary: 'Prelude, Showbiz, Blackout', order: 1 },
  variables: { title: 'Variables & Arithmetic', summary: 'New Born, Fillip, Hyper Music…', order: 2 },
  constants: { title: 'Constants', summary: 'Big Freeze', order: 3 },
  fibonacci: { title: 'Fibonacci', summary: 'Hysteria while loop', order: 4 },
  fizzbuzz: { title: 'FizzBuzz', summary: 'Resistance / Unnatural Selection / Defector', order: 5 },
  factorial: { title: 'Recursive Factorial', summary: 'Algorithm and Survival', order: 6 },
  'boolean-logic': { title: 'Boolean Logic', summary: 'Be With You, The Dark Side', order: 7 },
  'error-handling': { title: 'Error Handling', summary: 'Save Me, Mercy, Aftermath', order: 8 },
  primes: { title: 'Prime Numbers', summary: 'Trial division', order: 9 },
  'bubble-sort': { title: 'Bubble Sort', summary: 'Nested loops, in-place swaps', order: 10 },
  'binary-search': { title: 'Binary Search', summary: 'Dig Down and The Void', order: 11 },
  'recursive-fibonacci': { title: 'Recursive Fibonacci', summary: 'Tree recursion', order: 12 },
  arrays: { title: 'Array Manipulation', summary: 'Drones, Pressure, Escape, Reapers', order: 13 },
  collections: { title: 'Dictionaries & Sets', summary: 'Map of the Problematique, Animals', order: 14 },
  'higher-order': { title: 'Higher-Order Functions', summary: 'Map of Your Head, filters, compose', order: 15 },
  closures: { title: 'Closures', summary: 'Counters and adders', order: 16 },
  calculator: { title: 'Calculator', summary: 'Interactive input with Screenager', order: 17 },
  'guessing-game': { title: 'Guessing Game', summary: 'Random 1-8 and input', order: 18 },
  'themed-errors': { title: 'Themed Errors', summary: 'Every error, on purpose', order: 19 },
  'towers-of-hanoi': { title: 'Towers of Hanoi', summary: 'Classic recursion', order: 20 },
  'word-frequency': { title: 'Word Frequency', summary: 'Counting with dictionaries', order: 21 },
  'n-queens': { title: 'N-Queens Solver', summary: 'Backtracking with sets', order: 22 },
  brainfuck: { title: 'Brainfuck Interpreter', summary: 'Proof of Turing-completeness', order: 23 },
};

export const EXAMPLES: Example[] = Object.entries(sources)
  .map(([path, source]) => {
    const id = path.split('/').pop()!.replace(/\.exo$/, '');
    const meta = META[id] ?? { title: id, summary: '', order: 99 };
    const input = inputs[path.replace(/\.exo$/, '.input')];
    return { id, title: meta.title, summary: meta.summary, source, order: meta.order, ...(input ? { sampleInput: input } : {}) };
  })
  .sort((a, b) => a.order - b.order)
  .map(({ order: _order, ...e }) => e);

export const DEFAULT_PROGRAM = `Prelude
The Small Print Welcome to Simulation Theory, the Exogenesis playground.
The Small Print Press Run (or Ctrl/Cmd+Enter). Hover any title to see its song.

Algorithm factorial(n)
    Resistance n Compliance 0
        Survival 1
    Take a Bow
    Survival n Thought Contagion factorial(n Shrinking Universe 1)
Take a Bow

Time Is Running Out i Follow Me 1, 6
    Showbiz i, "! =", factorial(i)
Take a Bow
Blackout
`;
