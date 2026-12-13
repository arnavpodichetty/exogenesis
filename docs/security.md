# Security and Limits

## Untrusted programs

Every Exogenesis program is treated as untrusted.

- The interpreter never uses `eval`, `new Function` or any other way of running
  JavaScript. Exogenesis is never compiled to JavaScript.
- Programs only ever see Exogenesis values. No host object, prototype or
  global is reachable. Dictionaries and sets are backed by `Map` with encoded
  keys, so keys such as `"__proto__"` and `"constructor"` are plain data.
- `Plug In Baby` only accepts approved standard library module names. There is
  no file system, network, shell or package access, from the CLI or from the
  browser.
- Output is rendered as text (React text nodes), never as HTML.

## Resource limits

| Limit | Default | Error |
|---|---|---|
| Instructions | 50,000,000 | Stockholm Syndrome |
| Active execution time | 15 s | Time Is Running Out |
| Call depth | 400 | Space Dementia |
| Output characters | 2,000,000 | Supermassive Black Hole |
| Elements per collection | 1,000,000 | Supermassive Black Hole |
| Characters per string | 1,000,000 | Supermassive Black Hole |

The CLI can change these with flags. Limit errors cannot be caught by `Mercy`.

## Browser specifics

- Programs run in a dedicated Web Worker, so the page stays responsive.
- **Stop** terminates the worker, which interrupts any program, including a
  tight infinite loop.
- Shared links (`#code=…`) are size-checked (at most 64 KB compressed and
  100 KB of source), validated and decompressed defensively. A shared program
  is loaded into the editor but **never run automatically**.
- Uploaded files must be `.exo` (or `.txt`), at most 1 MB, and valid UTF-8
  text.

## Known limitations

- JavaScript cannot measure memory precisely. The collection, string and
  output limits bound the obvious ways a program can grow, but a program can
  still use a lot of memory through many medium-sized structures. The browser
  tab or worker would then run out of memory. Treat the limits as safeguards,
  not a guaranteed sandbox.
- Deep recursion uses the JavaScript stack. The default call-depth limit is
  set well below what Node and modern browsers allow. If the host stack runs
  out first anyway, the error is still reported as Space Dementia.
- Reaching the instruction budget does not prove that a program contains an
  infinite loop. It only means the program exceeded the configured limit.
