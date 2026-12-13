# Introduction

Exogenesis is a programming language made entirely from the discography of
Muse. Every keyword, operator and built-in function is the title of a real Muse
song, album or EP, checked against MuseWiki. A loop is a `Hysteria`, a function
is an `Algorithm` and an error is an `Apocalypse Please`.

It is also a real language. It has a formal grammar and a hand-written lexer,
parser and interpreter. It supports closures, recursion, collections and
exception handling, and it is Turing-complete: the examples include a working
Brainfuck interpreter written in Exogenesis.

> Exogenesis is an unofficial fan-made project. It is not affiliated with,
> endorsed by or connected to Muse or their management.

## Getting started

The quickest way to try Exogenesis is the browser playground, **Simulation
Theory**. You do not need to install anything or create an account.

1. Open the playground. A starter program is already in the editor.
2. Press **Run** or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd>.
3. Hover over any title to see what it does and which song it comes from.
4. Open **Examples** to load one of the example programs.

If you have never programmed before, here is what to know. A program is a list
of instructions, one per line, which the computer carries out from top to
bottom. Most instructions start with a Muse title that says what to do.
`Showbiz` puts something on the screen.

## Installation

The playground runs entirely in your browser. To run Exogenesis files from a
terminal, install the command-line tool, `exo`. It needs Node.js 20 or newer.

```sh
git clone <this repository> exogenesis
cd exogenesis
npm install
npm run build
npm link -w @exogenesis/cli   # makes the `exo` command available globally
exo --version
```

Without `npm link`, you can call the CLI directly:
`node packages/cli/dist/main.js run program.exo`.

| Command | What it does |
|---|---|
| `exo run program.exo` | Run a program |
| `exo program.exo` | Shorthand for `exo run` |
| `exo check program.exo` | Check syntax and report warnings without running |
| `exo repl` | Start **Screenager**, the interactive terminal |
| `exo reference while` | Find the Muse title for a concept |
| `exo --help`, `exo --version` | Show help or the version |

To change the resource limits, use `--max-instructions`, `--max-time` (in ms),
`--max-depth` and `--max-output`. Add `--profile` to print the **Time Is
Running Out** execution profile.

Exit codes:

| Code | Meaning |
|---|---|
| 0 | Success (including `Blackout`) |
| 1 | Runtime error |
| 2 | Syntax error |
| 3 | A resource limit was exceeded |
| 64 | Usage error |
| 66 | File missing, unreadable or invalid |

## Hello World

```exo
Prelude
Showbiz "Hello, World!"
Blackout
```

```output
Hello, World!
```

`Prelude` optionally opens a program, `Showbiz` prints, and `Blackout` ends the
program. Only the middle line is required:

```exo
Showbiz "Hello, World!"
```

```output
Hello, World!
```

In the Screenager REPL:

```text
$ exo repl
Screenager — Exogenesis 1.0.0 REPL. Type .help for help, .exit to leave.
exo> New Born x Follow Me 6
exo> x Thought Contagion 7
=> 42
exo> .exit
```
