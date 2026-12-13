# Formal Grammar

This is the grammar of Exogenesis 1.0 in EBNF. The parser
(`packages/core/src/parser/parser.ts`) is a hand-written recursive descent
parser that uses Pratt-style precedence climbing for expressions. It follows
this grammar exactly.

## Lexical grammar

```ebnf
(* Keywords are the Muse titles in the central registry
   (packages/core/src/registry/registry.ts). They match case-insensitively,
   one or more spaces/tabs may separate their words, the longest title wins,
   and a title must not run into a following letter, digit or underscore. *)
KEYWORD     = ? any registry title ? ;

IDENT       = ( letter | "_" ) { letter | digit | "_" } ;   (* case-sensitive, not a title *)
NUMBER      = digit { digit } [ "." digit { digit } ] ;
STRING      = '"' { char | escape } '"' ;                 (* single line *)
escape      = "\" ( "n" | "t" | "r" | '"' | "\" | "0" | "u{" hex { hex } "}" ) ;
COMMENT     = "The Small Print" { any char except newline } ;
NEWLINE     = "\n" { "\n" } ;                               (* blank lines collapse *)
PUNCT       = "(" | ")" | "[" | "]" | "," ;
```

Spaces and tabs separate tokens. Indentation has no meaning. Statements end at
a newline. Inside `( … )` and `[ … ]`, newlines between arguments, elements
and operators are ignored.

## Syntactic grammar

```ebnf
program        = [ "Prelude" NEWLINE ] { statement NEWLINE } EOF ;

block          = NEWLINE { statement NEWLINE } ;     (* ends at the next closing keyword *)

statement      = declaration
               | assignment
               | step
               | print
               | delete
               | if_stmt
               | while_stmt
               | loop_stmt
               | for_stmt
               | "Break It to Me"
               | "Get Up and Fight"
               | function_decl
               | return_stmt
               | import_stmt
               | try_stmt
               | throw_stmt
               | "Blackout"
               | call_expression ;                    (* bare values are allowed only in the REPL *)

declaration    = ( "New Born" | "The Globalist" ) IDENT [ "Follow Me" expression ]
               | "Big Freeze" IDENT "Follow Me" expression ;
assignment     = target "Follow Me" expression ;
target         = IDENT { "[" expression "]" } ;
step           = ( "Uprising" | "Falling Down" ) target ;
print          = "Showbiz" [ expression { "," expression } ] ;
delete         = "Citizen Erased" IDENT ;

if_stmt        = "Resistance" expression block
                 { "Unnatural Selection" expression block }
                 [ "Defector" block ]
                 "Take a Bow" ;
while_stmt     = "Hysteria" expression block "Take a Bow" ;
loop_stmt      = "Endlessly" block "Take a Bow" ;
for_stmt       = "Time Is Running Out" IDENT "Follow Me" expression
                 [ "," expression [ "," expression ] ]      (* start, end, step: counting form *)
                 block "Take a Bow" ;                       (* no comma: for-each form *)

function_decl  = "Algorithm" IDENT "(" [ params ] ")" block "Take a Bow" ;
params         = IDENT { "," IDENT } ;
return_stmt    = "Survival" [ expression ] ;
import_stmt    = "Plug In Baby" STRING ;

try_stmt       = "Save Me" block
                 [ "Mercy" [ IDENT ] block ]
                 [ "Aftermath" block ]
                 "Take a Bow" ;                             (* at least one of Mercy / Aftermath *)
throw_stmt     = "Apocalypse Please" expression ;

(* Expressions, loosest binding first *)
expression     = or_expr ;
or_expr        = and_expr { "Kill or Be Killed" and_expr } ;
and_expr       = not_expr { "Be With You" not_expr } ;
not_expr       = "The Dark Side" not_expr | equality ;
equality       = comparison { ( "Compliance" | "Revolt" ) comparison } ;
comparison     = additive { ( "Supremacy" | "Minimum" ) additive } ;
additive       = multiplicative { ( "Fillip" | "Shrinking Universe" ) multiplicative } ;
multiplicative = unary { ( "Thought Contagion" | "Micro Cuts" | "Space Debris" ) unary } ;
unary          = "Shrinking Universe" unary | power ;
power          = postfix [ "Hyper Music" unary ] ;           (* right-associative *)
postfix        = primary { "(" [ arguments ] ")" | "[" expression "]" } ;
arguments      = expression { "," expression } ;
primary        = NUMBER | STRING
               | "Bliss" | "Dead Inside" | "The Void"
               | IDENT
               | BUILTIN                                    (* e.g. Megalomania, Drones *)
               | "[" [ arguments ] "]"
               | "(" expression ")"
               | lambda ;
lambda         = "Algorithm" "(" [ params ] ")" block "Take a Bow" ;
```

## Operator precedence

From tightest to loosest binding:

| Level | Construct | Titles | Associativity |
|---|---|---|---|
| 10 | Grouping, calls, indexing | `( )`, `f(x)`, `a[i]` | left |
| 9 | Exponentiation | Hyper Music | right |
| 8 | Unary negation | Shrinking Universe (prefix) | prefix |
| 7 | Multiplicative | Thought Contagion, Micro Cuts, Space Debris | left |
| 6 | Additive | Fillip, Shrinking Universe | left |
| 5 | Comparison | Supremacy, Minimum | left |
| 4 | Equality | Compliance, Revolt | left |
| 3 | Logical NOT | The Dark Side (prefix) | prefix |
| 2 | Logical AND | Be With You | left, short-circuit |
| 1 | Logical OR | Kill or Be Killed | left, short-circuit |

How unary minus and exponentiation interact:

* `Shrinking Universe 2 Hyper Music 2` is `-(2 ** 2)` = `-4`.
* `2 Hyper Music Shrinking Universe 1` is `2 ** (-1)` = `0.5`. The exponent may itself start with a negation.
* `2 Hyper Music 3 Hyper Music 2` is `2 ** (3 ** 2)` = `512`.

Calls and indexing share the postfix level and apply left to right, so
`table[0](1)` indexes first and then calls.

There are no titles for `>=` and `<=`. No Muse title fits them well enough, so
you write them with The Dark Side instead:

* `a >= b` is written `The Dark Side a Minimum b`.
* `a <= b` is written `The Dark Side a Supremacy b`.
