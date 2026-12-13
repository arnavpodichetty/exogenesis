# Example Programs

The **Showbiz** collection lives in [`examples/`](../examples). Each `.exo`
file has a `.expected` file with its exact output, and an `.input` file if it
reads input. The test suite runs every one of them, in Node and through the
CLI. All of them are available in the playground's **Examples** menu.

## The collection

| File | Shows |
|---|---|
| `hello-world.exo` | Prelude, Showbiz, Blackout |
| `variables.exo` | Arithmetic operators |
| `constants.exo` | Big Freeze |
| `fibonacci.exo` | Hysteria while loop |
| `fizzbuzz.exo` | Resistance / Unnatural Selection / Defector |
| `factorial.exo` | Recursion with Algorithm and Survival |
| `boolean-logic.exo` | Be With You, The Dark Side |
| `error-handling.exo` | Save Me, Mercy, Aftermath |
| `primes.exo` | Prime numbers by trial division |
| `bubble-sort.exo` | Nested loops and in-place swaps |
| `binary-search.exo` | Dig Down, returning The Void |
| `recursive-fibonacci.exo` | Tree recursion |
| `arrays.exo` | Drones, Pressure, Escape, Reapers, Explorers |
| `collections.exo` | Dictionaries and sets |
| `higher-order.exo` | Map of Your Head, filtering, compose, a hand-written reduce |
| `closures.exo` | Counters, adders, loop-variable capture |
| `calculator.exo` | Interactive input with Screenager |
| `guessing-game.exo` | Random 1-8 and an input loop |
| `themed-errors.exo` | Triggers and catches each themed error, then raises one uncaught |
| `towers-of-hanoi.exo` | Classic recursion |
| `word-frequency.exo` | Counting words with a dictionary, sorting with a comparator |
| `n-queens.exo` | Backtracking solver (92 solutions for 8 queens) |
| `brainfuck.exo` | A Brainfuck interpreter, which shows Exogenesis is Turing-complete |

## Closures and higher-order functions

```exo
Algorithm compose(f, g)
    Survival Algorithm(x)
        Survival f(g(x))
    Take a Bow
Take a Bow

Algorithm double(x)
    Survival x Thought Contagion 2
Take a Bow

New Born quadruple Follow Me compose(double, double)
Showbiz quadruple(5)
Showbiz Map of Your Head(["a", "b"], Algorithm(letter, index)
    Survival Something Human(index) Fillip letter
Take a Bow)
```

```output
20
["0a", "1b"]
```

## Why Exogenesis is Turing-complete

`brainfuck.exo` implements a full Brainfuck interpreter, using an array as the
tape, a dictionary for bracket jumps and a `Hysteria` loop as the fetch-execute
cycle. Brainfuck is Turing-complete, so Exogenesis is too, given unbounded
memory and no execution limits. Real runs use the configured instruction, time
and size limits.

```text
$ exo run examples/brainfuck.exo
Hello World!
```
