# Revelations — Exogenesis changelog

## 1.0.0 — 2026-12-12

First public release.

### Name
- The language is named **Exogenesis**, after the three-part *Exogenesis: Symphony* that closes *The Resistance* (2009). It was developed as MuseScript: the command is now `exo`, program files use `.exo` (the playground still opens `.muse` files), and the packages are `@exogenesis/core`, `@exogenesis/cli` and `@exogenesis/playground`. Work autosaved in the playground under the old name is still loaded.

### Language
- A formal EBNF grammar (`docs/grammar.md`), a longest-match lexer for multi-word titles, a recursive-descent/Pratt parser and a generator-based tree-walking interpreter.
- Numbers, strings, booleans, The Void, arrays, dictionaries, sets and first-class functions with closures.
- Variables (New Born), constants (Big Freeze), globals (The Globalist), deletion (Citizen Erased), Uprising / Falling Down.
- Resistance / Unnatural Selection / Defector, Hysteria, Endlessly, Time Is Running Out (counting and for-each forms), Break It to Me, Get Up and Fight.
- Algorithm (named and anonymous), Survival, recursion, hoisting.
- Save Me / Mercy / Aftermath and Apocalypse Please.
- Strict semantics: no truthiness, no implicit coercion, structural equality, floored modulo.

### The Resistance (standard library)
- 23 built-ins, each one a verified Muse title, including Map of Your Head (map), Hate This & I'll Love You (filter), Megalomania (length), Pressure (append), Unravelling (split), Uno (to number) and Dig Down (floor).

### Tooling
- `exo` CLI: `run`, `check`, `repl` (Screenager), `reference`, configurable limits, `--profile` (Time Is Running Out), meaningful exit codes.
- Simulation Theory browser IDE: Monaco with registry-driven highlighting, autocomplete and hover, a Web Worker runner with reliable Stop, interactive input, The Handler debugger, profiling, sharing, upload/download and autosave.
- Themed error system (Apocalypse Please) with stable codes, code frames, hints and call stacks.
- The 2nd Law documentation, searchable in the IDE by Muse title or by conventional name.

### Changes from the original design
- **Disconnected** (import failure) is listed on MuseWiki only as an unreleased demo, so it was replaced with **Isolated System**.
- Muse titles were added for length (Megalomania), append (Pressure), split (Unravelling), number conversion (Uno), floor (Dig Down), map (Map of Your Head) and filter (Hate This & I'll Love You).
- No titles were added for `>=`/`<=`, min/max, reduce or square root, because no Muse title fits them well. Write them with The Dark Side, Supremacy or Hyper Music 0.5 instead.
- Screenager is a built-in function (`Screenager("prompt")`) so it can be used inside expressions.
- Panic Station is the assertion built-in, so the Panic Station error has something that raises it.
