# Exogenesis

A programming language where every keyword is a Muse song, album or EP title.

![The Exogenesis browser editor running FizzBuzz](docs/images/playground.png)

```exo
Prelude
Algorithm factorial(n)
    Resistance n Compliance 0
        Survival 1
    Take a Bow
    Survival n Thought Contagion factorial(n Shrinking Universe 1)
Take a Bow

Time Is Running Out i Follow Me 1, 5
    Showbiz i, "! =", factorial(i)
Take a Bow
Blackout
```

```output
1 ! = 1
2 ! = 2
3 ! = 6
4 ! = 24
5 ! = 120
```

It's a real language: it has its own grammar, parser and interpreter. To show
it can compute anything, one of the examples is a Brainfuck interpreter
written in Exogenesis.

## Try it

You need Node.js 20 or newer.

```sh
npm install
npm run dev      # opens the editor at http://localhost:5173
```

The browser editor, **Simulation Theory**, lets you write, run, debug and
share programs, and it has the docs built in. Press <kbd>Ctrl/Cmd+Enter</kbd>
to run.

To use Exogenesis from the terminal instead:

```sh
npm run build
npm link -w @exogenesis/cli   # adds the `exo` command

exo run examples/fizzbuzz.exo
exo repl                      # interactive terminal
exo reference while           # find the Muse title for a concept
```

## Cheat sheet

| You want… | Exogenesis |
|---|---|
| print · input | `Showbiz "Hello", name` · `Screenager("Your name? ")` |
| comment | `The Small Print this is ignored` |
| variable · constant | `New Born x Follow Me 1` · `Big Freeze pi Follow Me 3.14` |
| `+ - * /` | `Fillip` · `Shrinking Universe` · `Thought Contagion` · `Micro Cuts` |
| `> < == !=` | `Supremacy` · `Minimum` · `Compliance` · `Revolt` |
| `and or not` | `Be With You` · `Kill or Be Killed` · `The Dark Side` |
| `true false null` | `Bliss` · `Dead Inside` · `The Void` |
| if · else | `Resistance` … `Defector` … `Take a Bow` |
| while · for | `Hysteria cond` · `Time Is Running Out i Follow Me 1, 10` |
| function · return | `Algorithm f(a, b)` … `Take a Bow` · `Survival value` |
| try · catch | `Save Me` … `Mercy e` … `Take a Bow` |
| end any block | `Take a Bow` |

Conditions must be `Bliss` or `Dead Inside`; there is no truthiness. The full
language is in [docs/language.md](docs/language.md), the built-in functions are
in [docs/stdlib.md](docs/stdlib.md), and every title is listed in
[docs/reference.md](docs/reference.md).

## Project layout

```text
packages/core      the language: lexer, parser and interpreter
packages/cli       the `exo` command
apps/playground    the browser editor
examples/          23 example programs
docs/              documentation
```

## Development

```sh
npm test            # unit tests
npm run test:e2e    # browser tests (first run: npx playwright install chromium)
npm run typecheck
npm run lint
```

`npm run build` puts a static site in `apps/playground/dist` that works on any
static host. For GitHub Pages, set Pages to deploy from "GitHub Actions" and
the included workflow takes care of the rest.

## Disclaimer

Exogenesis is an unofficial fan project. It is not affiliated with Muse. Titles
were checked against [MuseWiki](https://musewiki.org). The project contains no
lyrics, artwork or recordings.

[MIT License](LICENSE)
