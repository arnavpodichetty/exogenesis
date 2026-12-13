# The Language

## Language syntax

A Exogenesis program is a sequence of **statements**, one per line.

- **Keywords** are Muse titles. They are matched without regard to case
  (`showbiz` works), and multi-word titles may have extra spaces between their
  words. A title is one token, so `The Dark Side` is a single operator.
- **Names** (variables, functions, parameters) are made of letters, digits and
  underscores, and they are case-sensitive: `score` and `Score` are different
  names. A name cannot be a Muse title, but it can be one word of a longer
  title, so `Time` and `Map` are allowed as names.
- **Blocks** are closed with `Take a Bow`. Indentation is optional and only
  helps readability.
- **Comments** start with `The Small Print` and run to the end of the line.
- The only punctuation is `( ) [ ] ,` and `"` for strings. There are no symbolic
  operators such as `+` or `==`.

```exo
The Small Print This is a comment.
New Born greeting Follow Me "Hello"   The Small Print comments can follow code
Showbiz greeting, "from Exogenesis"
```

```output
Hello from Exogenesis
```

Inside parentheses and brackets, a long expression or list can continue on the
next line:

```exo
New Born albums Follow Me [
    "Showbiz",
    "Origin of Symmetry",
    "Absolution"
]
Showbiz Megalomania(albums)
```

```output
3
```

## Data types

| Type | Examples | Notes |
|---|---|---|
| number | `42`, `3.14`, `Shrinking Universe 7` | One numeric type (64-bit floating point). Whole numbers print without decimals. |
| string | `"Uprising"`, `"line\nbreak"` | Immutable text. Escapes: `\n \t \r \" \\ \0 \u{1F3B8}` |
| boolean | `Bliss`, `Dead Inside` | true and false |
| The Void | `The Void` | The absence of a value (null) |
| array | `[1, 2, 3]`, `Drones(1, 2, 3)` | Ordered, zero-indexed, mutable |
| dictionary | `Map of the Problematique("a", 1)` | Key-value pairs in insertion order. Keys are strings, numbers or booleans. |
| set | `Animals(1, 2, 3)` | Unique strings, numbers, booleans or The Void, in insertion order |
| function | `Algorithm(x) … Take a Bow`, `Megalomania` | First-class values |

Numbers print rounded to 15 significant digits, which hides floating-point
noise:

```exo
Showbiz 0.1 Fillip 0.2
Showbiz 10 Micro Cuts 4
Showbiz 2 Hyper Music 0.5
```

```output
0.3
2.5
1.4142135623731
```

That last line is `√2`: `Hyper Music 0.5` takes a square root.

### Equality, truthiness and coercion

Exogenesis prefers explicit behaviour to guesswork:

- **No implicit conversion.** `"1" Fillip 1` is an error. Use
  `Something Human(…)` to make a string and `Uno(…)` to make a number.
- **No truthiness.** Conditions (`Resistance`, `Hysteria`, `Be With You`,
  `Kill or Be Killed`, `The Dark Side`) must be `Bliss` or `Dead Inside`.
  Anything else raises an error, so `Resistance count` must be written
  `Resistance count Revolt 0`.
- **Equality is structural and strict.** Values of different types are never
  equal (`1 Compliance "1"` is `Dead Inside`). Arrays, dictionaries and sets
  compare by their contents. Functions are equal only to themselves.
- **Ordering** with `Supremacy` / `Minimum` works on two numbers or two strings.
  Strings compare by character code.

```exo
Showbiz 1 Compliance "1"
Showbiz [1, [2, 3]] Compliance [1, [2, 3]]
Showbiz Animals(1, 2) Compliance Animals(2, 1)
Showbiz "Muse" Fillip Something Human(1994)
Showbiz Uno("41") Fillip 1
```

```output
Dead Inside
Bliss
Bliss
Muse1994
42
```

## Variables and constants

| Title | Meaning |
|---|---|
| `New Born name Follow Me value` | Declare a mutable variable in the current block. The value is optional and defaults to The Void. |
| `Big Freeze name Follow Me value` | Declare a constant. Reassigning it raises **Won't Stand Down**. |
| `The Globalist name Follow Me value` | Declare (or update) a global variable, even from inside a function |
| `name Follow Me value` | Assign to an existing variable |
| `Uprising name` / `Falling Down name` | Add or subtract 1 |
| `Citizen Erased name` | Delete a variable |

**Scoping is lexical and block-based.** Each block (`Resistance`, `Hysteria`,
loop bodies, functions, `Save Me` …) creates a new scope. Each loop iteration
gets a fresh scope. Assignment changes the nearest enclosing variable with that
name. Declaring a name again in an inner block **shadows** the outer variable.
Declaring it twice in the same block is an error.

```exo
New Born band Follow Me "Muse"
Resistance Bliss
    New Born band Follow Me "Rocket Baby Dolls"
    Showbiz "inner:", band
Take a Bow
Showbiz "outer:", band

Big Freeze members Follow Me ["Matt", "Chris", "Dom"]
Pressure(members, "Morgan")
Showbiz members
```

```output
inner: Rocket Baby Dolls
outer: Muse
["Matt", "Chris", "Dom", "Morgan"]
```

Big Freeze freezes the binding, not the contents. A frozen array can still be
changed with `Pressure`, but `members Follow Me []` would fail.

Using a variable that does not exist raises **Citizen Erased**:

```text
Citizen Erased
UndefinedVariableError
Line 1, Column 9
Variable 'counter' has not been declared.
1 | Showbiz counter
            ^^^^^^^
Declare it using New Born before accessing it.
```

## Arithmetic operators

| Title | Operation | Example | Result |
|---|---|---|---|
| Fillip | addition (and joining strings or arrays) | `7 Fillip 3` | 10 |
| Shrinking Universe | subtraction; negation in front of a value | `7 Shrinking Universe 3` | 4 |
| Thought Contagion | multiplication | `7 Thought Contagion 3` | 21 |
| Micro Cuts | division | `7 Micro Cuts 2` | 3.5 |
| Space Debris | modulo (floored, takes the sign of the divisor) | `7 Space Debris 3` | 1 |
| Hyper Music | exponentiation (right-associative) | `2 Hyper Music 10` | 1024 |

Dividing or taking the modulo by zero raises **The Void**. Results too large to
represent raise **Apocalypse Please**. Use `Dig Down(x)` for integer division
(floor).

```exo
New Born x Follow Me 10
New Born y Follow Me 5
Showbiz x Fillip y
Showbiz x Shrinking Universe y
Showbiz x Thought Contagion y
Showbiz x Micro Cuts y
Showbiz x Space Debris y
Showbiz x Hyper Music y
Showbiz Shrinking Universe 2 Hyper Music 2
Showbiz Dig Down(17 Micro Cuts 5)
```

```output
15
5
50
2
0
100000
-4
3
```

`Shrinking Universe 2 Hyper Music 2` is `-(2²) = -4`, because exponentiation
binds tighter than negation. The full precedence table is in the
[formal grammar](#doc-formal-grammar-operator-precedence).

## Boolean logic

| Title | Operation |
|---|---|
| `Bliss` / `Dead Inside` | true / false |
| `a Be With You b` | AND (short-circuit) |
| `a Kill or Be Killed b` | OR (short-circuit) |
| `The Dark Side a` | NOT |
| `a Compliance b` / `a Revolt b` | equal / not equal |
| `a Supremacy b` / `a Minimum b` | greater than / less than |

There are no separate titles for `>=` and `<=`. No Muse title fits them well
enough, so you write them with `The Dark Side`: `a >= b` is
`The Dark Side a Minimum b`.

Short-circuiting means the right side is only evaluated when it is needed:

```exo
New Born alive Follow Me Bliss
New Born defeated Follow Me Dead Inside
Resistance alive Be With You The Dark Side defeated
    Showbiz "Survival"
Defector
    Showbiz "Blackout"
Take a Bow

New Born divisor Follow Me 0
Showbiz divisor Revolt 0 Be With You 10 Micro Cuts divisor Supremacy 1
Showbiz The Dark Side 5 Minimum 5
```

```output
Survival
Dead Inside
Bliss
```

## Control flow

### Conditionals: Resistance, Unnatural Selection, Defector

```exo
New Born i Follow Me 15
Resistance i Space Debris 15 Compliance 0
    Showbiz "FizzBuzz"
Unnatural Selection i Space Debris 3 Compliance 0
    Showbiz "Fizz"
Defector
    Showbiz i
Take a Bow
```

```output
FizzBuzz
```

### While loops: Hysteria

```exo
New Born a Follow Me 0
New Born b Follow Me 1
New Born i Follow Me 0
Hysteria i Minimum 10
    Showbiz a
    New Born temp Follow Me a Fillip b
    a Follow Me b
    b Follow Me temp
    Uprising i
Take a Bow
```

```output
0
1
1
2
3
5
8
13
21
34
```

### For loops: Time Is Running Out

The counting form runs from the start to the end **inclusive**. The step
defaults to 1, and if the start is already past the end the body never runs.
Count down with a negative step:

```exo
Time Is Running Out i Follow Me 1, 3
    Showbiz i
Take a Bow
Time Is Running Out i Follow Me 10, 0, Shrinking Universe 5
    Showbiz i
Take a Bow
```

```output
1
2
3
10
5
0
```

The each form visits array elements, set elements, dictionary keys, or the
characters of a string. It loops over a snapshot, so changing the collection
inside the loop does not affect the iteration.

```exo
Time Is Running Out album Follow Me ["Drones", "Simulation Theory"]
    Showbiz album
Take a Bow
```

```output
Drones
Simulation Theory
```

### Infinite loops, break and continue

`Endlessly` repeats forever. `Break It to Me` leaves the innermost loop and
`Get Up and Fight` skips to its next iteration.

```exo
New Born n Follow Me 0
Endlessly
    Uprising n
    Resistance n Space Debris 2 Compliance 0
        Get Up and Fight
    Take a Bow
    Resistance n Supremacy 7
        Break It to Me
    Take a Bow
    Showbiz n
Take a Bow
```

```output
1
3
5
7
```

`Blackout` ends the whole program immediately and successfully.

## Functions and recursion

`Algorithm` declares a function and `Survival` returns a value from it. A
function that ends without `Survival` returns The Void. Functions must be
called with exactly the right number of arguments.

Function declarations are **hoisted** within their block, so functions can
call each other in any order.

```exo
Algorithm factorial(n)
    Resistance n Compliance 0
        Survival 1
    Take a Bow
    Survival n Thought Contagion factorial(n Shrinking Universe 1)
Take a Bow
Showbiz factorial(5)
```

```output
120
```

### First-class functions and closures

Functions are values. `Algorithm(params) … Take a Bow` without a name creates
an anonymous function. A function **captures** the variables around it by
reference, and they stay alive as long as the function does.

```exo
Algorithm makeCounter()
    New Born count Follow Me 0
    Survival Algorithm()
        Uprising count
        Survival count
    Take a Bow
Take a Bow

New Born next Follow Me makeCounter()
next()
next()
Showbiz next()

Showbiz Map of Your Head([1, 2, 3], Algorithm(x)
    Survival x Hyper Music 2
Take a Bow)
```

```output
3
[1, 4, 9]
```

Recursion is limited to 400 nested calls by default. Going deeper raises
**Space Dementia**. In the CLI, `--max-depth` changes the limit.

## Collections

### Arrays

Arrays are zero-indexed and passed by reference, so two variables can share one
array. An index outside the array raises **Space Debris**. Negative indexes are
not allowed.

```exo
New Born band Follow Me ["Matt", "Chris"]
Pressure(band, "Dom")
Showbiz band[0], Megalomania(band)
band[1] Follow Me "Christopher"
Showbiz Escape(band), band
Showbiz [1, 2] Fillip [3]
```

```output
Matt 3
Dom ["Matt", "Christopher"]
[1, 2, 3]
```

### Dictionaries

```exo
New Born born Follow Me Map of the Problematique("Matt", 1978)
born["Dom"] Follow Me 1977
Showbiz born
Showbiz Explorers(born, "Chris")
Time Is Running Out name Follow Me born
    Showbiz name, born[name]
Take a Bow
```

```output
{"Matt": 1978, "Dom": 1977}
Dead Inside
Matt 1978
Dom 1977
```

Reading a missing key raises **Space Debris**. Check first with
`Explorers(dict, key)`. Keys are stored internally in a JavaScript `Map`, so
names like `"__proto__"` are ordinary keys with no special behaviour. The key
`1` and the key `"1"` are different.

### Sets

```exo
New Born seen Follow Me Animals("Uprising", "Hysteria", "Uprising")
Pressure(seen, "Madness")
Showbiz seen, Megalomania(seen), Explorers(seen, "Hysteria")
```

```output
Animals("Uprising", "Hysteria", "Madness") 3 Bliss
```

Strings can be indexed (`"Muse"[0]` is `"M"`) but not modified in place.

## Exception handling

`Save Me` protects a block. `Mercy` handles errors and `Aftermath` always runs
afterwards. `Apocalypse Please` raises any value as an exception.

```exo
Save Me
    Apocalypse Please "Something went wrong"
Mercy error
    Showbiz error
Aftermath
    Showbiz "Execution complete"
Take a Bow
```

```output
Something went wrong
Execution complete
```

A **built-in** error caught by `Mercy` arrives as a string in the form
`"Title: message"`:

```exo
Save Me
    Showbiz 1 Micro Cuts 0
Mercy problem
    Showbiz problem
Take a Bow
```

```output
The Void: Division by zero.
```

Rules:

- `Mercy` and `Aftermath` are each optional, but at least one is required.
- If `Mercy` itself raises an error, `Aftermath` still runs and then the new
  error continues upwards.
- A `Survival`, `Break It to Me` or `Get Up and Fight` inside `Aftermath`
  overrides the pending result.
- **Resource-limit errors** (Stockholm Syndrome, Time Is Running Out, Space
  Dementia, Supermassive Black Hole) cannot be caught. `Blackout` does not run
  pending `Aftermath` blocks.
- An exception that is never caught stops the program with
  **We Are Fucking Fucked** (`E_UNHANDLED`).

### Error titles

| Title | Error | Code |
|---|---|---|
| Apocalypse Please | General runtime error | `E_RUNTIME` |
| Map of the Problematique | Syntax error | `E_SYNTAX` |
| Citizen Erased | Undefined variable | `E_UNDEFINED` |
| The Void | Division by zero | `E_DIV_ZERO` |
| Supermassive Black Hole | Memory/size limit exceeded | `E_MEMORY` |
| Space Dementia | Recursion limit exceeded | `E_RECURSION` |
| Stockholm Syndrome | Instruction budget exhausted | `E_INSTRUCTION_LIMIT` |
| Time Is Running Out | Execution timeout | `E_TIMEOUT` |
| Panic Station | Assertion failed | `E_ASSERTION` |
| Won't Stand Down | Constant reassignment | `E_CONST_REASSIGN` |
| Space Debris | Index out of bounds / missing key | `E_INDEX` |
| Isolated System | Import failure | `E_IMPORT` |
| Blockades | Permission denied (reserved feature) | `E_PERMISSION` |
| Eternally Missed | Unexpected end of file | `E_EOF` |
| Dead Star | Unreachable code (warning) | `W_UNREACHABLE` |
| We Are Fucking Fucked | Unhandled exception | `E_UNHANDLED` |

An exhausted instruction budget (**Stockholm Syndrome**) does **not** prove
that a program contains an infinite loop. It only means the program used more
steps than the configured limit allows.
