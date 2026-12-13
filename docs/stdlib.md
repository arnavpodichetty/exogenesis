# Standard Library: The Resistance

The standard library is always available. `Plug In Baby "The Resistance"` is
accepted for clarity, but it is not needed. Every function is a Muse title and
a first-class value, so you can pass `Megalomania` or `Something Human` to
other functions.

## Collections

| Function | Equivalent | Description |
|---|---|---|
| `Drones(a, b, …)` | array constructor | New array (same as `[a, b, …]`) |
| `Map of the Problematique(k1, v1, k2, v2, …)` | dictionary constructor | New dictionary from key/value pairs |
| `Animals(a, b, …)` | set constructor | New set of unique primitive values |
| `Pressure(collection, value)` | append / push | Adds to the end of an array, or to a set. Modifies it in place and returns it. |
| `Reapers(collection, key)` | remove | Removes by array index, dictionary key or set value. Returns the removed value. |
| `Escape(array)` | pop | Removes and returns the last element |
| `Megalomania(value)` | length | Characters in a string; elements in an array, dictionary or set |
| `Origin of Symmetry(collection, comparator?)` | sort | Returns a new sorted array. The sort is stable. |
| `Explorers(collection, value)` | indexOf / contains | Index (or The Void) in arrays and strings; Bliss/Dead Inside in sets and dictionaries |
| `Map of Your Head(collection, fn)` | map | New array of `fn(element)`, or `fn(element, index)` if fn takes two parameters |
| `Hate This & I'll Love You(collection, fn)` | filter | Keeps the elements for which `fn` returns Bliss |

```exo
New Born scores Follow Me [42, 7, 19, 88]
Showbiz Origin of Symmetry(scores)
Showbiz Origin of Symmetry(scores, Algorithm(a, b)
    Survival b Shrinking Universe a
Take a Bow)
Showbiz Hate This & I'll Love You(scores, Algorithm(s)
    Survival s Supremacy 18
Take a Bow)
Showbiz Explorers(scores, 19), Explorers(scores, 100)
```

```output
[7, 19, 42, 88]
[88, 42, 19, 7]
[42, 19, 88]
2 The Void
```

There is no built-in reduce, because no Muse title fits it well. It takes only
a few lines to write one yourself (see the `higher-order` example).

## Strings and conversion

| Function | Equivalent | Description |
|---|---|---|
| `Something Human(value)` | toString | The printed form of any value |
| `Uno(value)` | toNumber | Converts a numeric string (or boolean). Returns The Void if the text is not a number. |
| `Unravelling(text, separator?)` | split | Splits a string; with no separator it splits into characters |
| `United States of Eurasia(array, separator?)` | join | Joins elements into a string |
| `Hexagons(value)` | hex | Number to hex string, or hex string to number |

```exo
New Born words Follow Me Unravelling("Knights of Cydonia", " ")
Showbiz words
Showbiz United States of Eurasia(words, "_")
Showbiz Uno("3.5") Thought Contagion 2, Uno("three")
Showbiz Hexagons(255), Hexagons("ff")
```

```output
["Knights", "of", "Cydonia"]
Knights_of_Cydonia
7 The Void
ff 255
```

## Numbers and randomness

| Function | Equivalent | Description |
|---|---|---|
| `Absolution(n)` | abs | Absolute value |
| `Dig Down(n)` | floor | Rounds down. Round to the nearest whole number with `Dig Down(n Fillip 0.5)`. |
| `Random 1-8()` | random | A random number in [0, 1) |
| `Random 1-8(low, high)` | random integer | A random whole number from low to high inclusive |
| `Unintended(collection)` | random choice | A random element of an array, set or string |

Square roots use `x Hyper Music 0.5`. There are no separate built-in min and
max functions, because no title fits them well. Write them with `Supremacy`.

## Input, output and debugging

| Title | Equivalent | Description |
|---|---|---|
| `Showbiz a, b, …` (statement) | print | Prints the values separated by spaces, then a newline |
| `Screenager(prompt?)` | input | Reads one line. Returns a string, or The Void when input has ended. |
| `Execution Commentary(values…)` | debug trace | Writes `[Execution Commentary] line N: …` to the trace channel (stderr in the CLI, green in the playground). Returns its first argument. |
| `Panic Station(condition, message?)` | assert | Raises **Panic Station** if the condition is Dead Inside |

## Modules

`Plug In Baby "name"` imports an approved standard library module. The only
module in Exogenesis 1.0 is `"The Resistance"`, and it is always loaded. Any
other name raises **Isolated System**. Exogenesis programs cannot load files,
reach the network or run shell commands.
