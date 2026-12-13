# Interpreter Architecture

## Overview

```text
                 ┌──────────────────────── @exogenesis/core (Origin of Symmetry) ───────────────────────┐
 source text ──► │ registry ─► lexer ─► tokens ─► parser ─► AST ─► analyzer ─► interpreter ◄─► stdlib │
                 │ (single source       (longest   (recursive     (Dead Star,   (generators,       │
                 │  of truth)            match)     descent +      imports)      limits, scopes)   │
                 │                                  Pratt)                                         │
                 └────────────────────────────────────▲───────────────────────────────────────────┘
                                                      │ injected host: write · readLine · random · now · trace · onPause
                      ┌───────────────────────────────┼─────────────────────────────┐
                      │                               │                             │
           CLI (@exogenesis/cli)          Web Worker (playground)            Tests (Vitest)
           stdin/stdout, REPL             postMessage, Stop = terminate()    runSync with fixed input
```

The core package has **no dependencies** and is compiled with `lib: ["ES2022"]`
and no DOM or Node type definitions. It cannot reach browser or Node APIs, and
the type checker enforces that. The CLI and the playground both import the same
code; there is no second implementation.

## Central registry

`packages/core/src/registry/registry.ts` lists every title, together with its
token id, category, programming equivalent, description, release, year, MuseWiki
URL, example, precedence and associativity. These are all derived from it:

- the lexer's keyword table (grouped by first letter, longest first),
- the parser's binary and prefix operator tables,
- the standard library's arity checks,
- the Monaco syntax highlighting, autocomplete and hover cards,
- the documentation's reference index and search, and `exo reference`.

Tests reject duplicate titles, duplicate ids and missing metadata, and they
check that operators carry precedence information.

## Lexer

At each token start, the lexer tries the registry titles that begin with the
current character, longest first. A title matches case-insensitively, allows
one or more spaces or tabs between its words, treats curly apostrophes as
straight ones, and must not run into a following letter, digit or underscore.
That is how `Showbizz` stays a name while `The Dark Side` becomes one token.
Strings are scanned before keywords and comments run to the end of the line, so
titles inside either are never recognised. Every token records its line,
column and offsets.

## Parser

The parser is recursive descent for statements, with precedence climbing for
expressions. Operator binding powers come from the registry. Statements end at
newlines. Inside `( )` and `[ ]`, newlines are skipped so lists can span lines,
but the bodies of anonymous functions restore normal statement parsing. Some
checks happen at parse time: `Break It to Me` outside a loop, `Survival`
outside a function, names that are Muse titles, and unclosed blocks (reported
as **Eternally Missed**, with the line where the block was opened).

## Interpreter

The interpreter walks the AST using **generator functions**. Evaluating an
expression or statement can `yield` a suspension to the host:

- `{ type: 'input' }` when `Screenager` needs a line,
- `{ type: 'pause' }` when **The Handler** stops at a breakpoint or step.

This gives one interpreter that runs both synchronously (`runSync` for tests
and piped input) and asynchronously (`run` awaits the host). Interactive input
in a Web Worker therefore works without `SharedArrayBuffer`, which would need
cross-origin isolation headers that static hosts often cannot set.

Other details:

- **Control flow** uses completion codes (normal, break, continue, return)
  instead of JavaScript exceptions. `Apocalypse Please` and `Blackout` use
  internal signal classes.
- **Scopes** are chains of `Environment` objects. Each block and each loop
  iteration gets its own scope, so closures capture loop variables correctly.
- **Function declarations** are hoisted per block.
- **Values** are tagged plain objects. Dictionaries and sets use `Map`, with
  keys encoded by type, so `1` and `"1"` differ and `__proto__` is just data.
- **Literal and identifier** operands are evaluated on a fast path without
  creating a generator object.

## Limits, profiling and debugging

Each statement and expression counts as one instruction. The interpreter checks
the instruction budget on every instruction, and the clock every 16,384
instructions. Time spent waiting for input or sitting at a debugger pause does
not count against the time limit. Statistics (time, instructions, call counts,
deepest call) feed the **Time Is Running Out** profiler in the CLI and the
playground.

**The Handler** supports breakpoints, step into, step over, step out, stop,
variable inspection by scope, and call stack inspection. It is implemented as
a suspension point before each statement and costs nothing when the debugger
is off.

## Playground

`apps/playground` is a React + Vite app built with Tailwind CSS and Monaco.
Programs run in a module Web Worker (`src/worker/museWorker.ts`). Output is
streamed on a 40 ms time budget, because the interpreter runs synchronously
between suspensions. **Stop** calls `worker.terminate()`, which interrupts even
a tight infinite loop, and a fresh worker is created for the next run. Linting
runs `check()` on the main thread after each edit and shows the results as
Monaco markers.

## Repository layout

```text
packages/core      lexer, parser, ast, runtime, interpreter, stdlib, errors, registry + tests
packages/cli       `exo` command, REPL (Screenager) + tests
apps/playground    Simulation Theory IDE + unit and Playwright tests
examples/          Showbiz collection with expected outputs
docs/              The 2nd Law (also rendered inside the playground)
```
