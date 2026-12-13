import type * as A from '../ast/ast.js';
import { MuseError, type Span } from '../errors/errors.js';
import { tokenize } from '../lexer/lexer.js';
import type { Token } from '../lexer/tokens.js';
import { REGISTRY, entry } from '../registry/registry.js';
import type { OperatorInfo } from '../registry/types.js';

export interface ParseOptions {
  /** Allow bare expressions (non-calls) as statements. Used by the REPL. */
  repl?: boolean;
}

/** Binary operator table, derived from the registry. */
const BINARY_OPS: ReadonlyMap<string, OperatorInfo & { title: string }> = new Map(
  REGISTRY.filter((e) => e.operator && e.operator.arity !== 'prefix').map((e) => [e.id, { ...e.operator!, title: e.title }]),
);
/** Prefix operator table, derived from the registry. */
const PREFIX_OPS: ReadonlyMap<string, OperatorInfo & { title: string }> = new Map(
  REGISTRY.filter((e) => e.operator && e.operator.arity !== 'binary').map((e) => [e.id, { ...e.operator!, title: e.title }]),
);
const BUILTIN_IDS: ReadonlySet<string> = new Set(REGISTRY.filter((e) => e.category === 'builtin').map((e) => e.id));

const BLOCK_OPENERS: Record<string, string> = {
  RESISTANCE: 'Resistance',
  HYSTERIA: 'Hysteria',
  ENDLESSLY: 'Endlessly',
  TIME_IS_RUNNING_OUT: 'Time Is Running Out',
  ALGORITHM: 'Algorithm',
  SAVE_ME: 'Save Me',
};

export function mergeSpans(a: Span, b: Span): Span {
  return { line: a.line, column: a.column, start: a.start, endLine: b.endLine, endColumn: b.endColumn, end: b.end };
}

export class Parser {
  private pos = 0;
  private loopDepth = 0;
  private functionDepth = 0;
  private groupDepth = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly options: ParseOptions = {},
  ) {}

  // ───────────────────────────── token helpers ─────────────────────────────

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)]!;
  }
  private next(): Token {
    const t = this.peek();
    if (t.type !== 'eof') this.pos++;
    return t;
  }
  private isKw(id: string, t: Token = this.peek()): boolean {
    return t.type === 'keyword' && t.value === id;
  }
  private skipNewlines(): void {
    while (this.peek().type === 'newline') this.pos++;
  }
  private describe(t: Token): string {
    switch (t.type) {
      case 'eof':
        return 'the end of the file';
      case 'newline':
        return 'the end of the line';
      case 'keyword':
        return `'${entry(t.value).title}'`;
      case 'string':
        return `the string ${t.text}`;
      default:
        return `'${t.text}'`;
    }
  }
  private error(t: Token, message: string, hint?: string): MuseError {
    if (t.type === 'eof') return new MuseError('E_EOF', message, t.span, hint);
    return new MuseError('E_SYNTAX', message, t.span, hint);
  }
  private expect(type: Token['type'], what: string, hint?: string): Token {
    const t = this.peek();
    if (t.type !== type) throw this.error(t, `Expected ${what} but found ${this.describe(t)}.`, hint);
    return this.next();
  }
  private expectKw(id: string, hint?: string): Token {
    const t = this.peek();
    if (!this.isKw(id, t)) throw this.error(t, `Expected '${entry(id).title}' but found ${this.describe(t)}.`, hint);
    return this.next();
  }
  private expectName(context: string): Token {
    const t = this.peek();
    if (t.type === 'keyword') {
      throw this.error(t, `'${entry(t.value).title}' is a reserved Muse title and cannot be used as ${context}.`, 'Choose a different name.');
    }
    return this.expect('identifier', context);
  }
  private endStatement(): void {
    const t = this.peek();
    if (t.type === 'newline') {
      this.next();
      return;
    }
    if (t.type === 'eof') return;
    throw this.error(t, `Unexpected ${this.describe(t)} after the end of the statement.`, 'Each statement goes on its own line.');
  }

  // ───────────────────────────── program & blocks ─────────────────────────────

  parseProgram(): A.Program {
    this.skipNewlines();
    const body: A.Stmt[] = [];
    const startTok = this.peek();
    if (this.isKw('PRELUDE')) {
      const t = this.next();
      body.push({ type: 'Prelude', span: t.span });
      this.endStatement();
    }
    while (this.peek().type !== 'eof') {
      this.skipNewlines();
      if (this.peek().type === 'eof') break;
      const t = this.peek();
      if (t.type === 'keyword' && ['TAKE_A_BOW', 'DEFECTOR', 'UNNATURAL_SELECTION', 'MERCY', 'AFTERMATH'].includes(t.value)) {
        throw this.error(t, `'${entry(t.value).title}' does not close or continue any open block.`, 'Check that every block has exactly one Take a Bow.');
      }
      body.push(this.parseStatement());
      this.endStatement();
    }
    const end = this.peek();
    return { type: 'Program', body, span: mergeSpans(startTok.span, end.span) };
  }

  /** Parse statements until one of the terminator keywords. Does not consume the terminator. */
  private parseBlock(opener: Token, terminators: string[]): A.Stmt[] {
    const savedGroup = this.groupDepth;
    this.groupDepth = 0;
    if (this.peek().type !== 'newline') {
      throw this.error(this.peek(), `Expected a new line after ${this.describe(opener)}, found ${this.describe(this.peek())}.`, 'Start the block body on the next line.');
    }
    const body: A.Stmt[] = [];
    for (;;) {
      this.skipNewlines();
      const t = this.peek();
      if (t.type === 'eof') {
        const title = BLOCK_OPENERS[opener.value] ?? this.describe(opener);
        throw new MuseError(
          'E_EOF',
          `The ${title} block opened on line ${opener.span.line} was never closed.`,
          opener.span,
          `Add 'Take a Bow' to close the ${title} block.`,
        );
      }
      if (t.type === 'keyword' && terminators.includes(t.value)) break;
      if (t.type === 'keyword' && ['TAKE_A_BOW', 'DEFECTOR', 'UNNATURAL_SELECTION', 'MERCY', 'AFTERMATH'].includes(t.value)) {
        throw this.error(t, `'${entry(t.value).title}' cannot appear inside this ${BLOCK_OPENERS[opener.value] ?? ''} block.`);
      }
      body.push(this.parseStatement());
      this.endStatement();
    }
    this.groupDepth = savedGroup;
    return body;
  }

  // ───────────────────────────── statements ─────────────────────────────

  parseStatement(): A.Stmt {
    const t = this.peek();
    if (t.type === 'keyword') {
      switch (t.value) {
        case 'PRELUDE':
          throw this.error(t, 'Prelude may only appear as the very first line of a program.');
        case 'NEW_BORN':
        case 'BIG_FREEZE':
        case 'THE_GLOBALIST':
          return this.parseDeclaration();
        case 'CITIZEN_ERASED': {
          this.next();
          const name = this.expectName('the variable to erase');
          return { type: 'Delete', name: name.value, span: mergeSpans(t.span, name.span) };
        }
        case 'UPRISING':
        case 'FALLING_DOWN': {
          this.next();
          const target = this.parseTarget(t);
          return { type: 'Step', delta: t.value === 'UPRISING' ? 1 : -1, target, span: mergeSpans(t.span, target.span) };
        }
        case 'SHOWBIZ':
          return this.parsePrint();
        case 'RESISTANCE':
          return this.parseIf();
        case 'HYSTERIA': {
          this.next();
          const condition = this.parseExpression();
          this.loopDepth++;
          const body = this.parseBlock(t, ['TAKE_A_BOW']);
          this.loopDepth--;
          const end = this.next();
          return { type: 'While', condition, body, span: mergeSpans(t.span, end.span) };
        }
        case 'ENDLESSLY': {
          this.next();
          this.loopDepth++;
          const body = this.parseBlock(t, ['TAKE_A_BOW']);
          this.loopDepth--;
          const end = this.next();
          return { type: 'Loop', body, span: mergeSpans(t.span, end.span) };
        }
        case 'TIME_IS_RUNNING_OUT':
          return this.parseFor();
        case 'BREAK_IT_TO_ME':
        case 'GET_UP_AND_FIGHT': {
          this.next();
          if (this.loopDepth === 0) throw this.error(t, `'${entry(t.value).title}' can only be used inside a loop.`, 'Loops are Hysteria, Endlessly and Time Is Running Out.');
          return { type: t.value === 'BREAK_IT_TO_ME' ? 'Break' : 'Continue', span: t.span };
        }
        case 'ALGORITHM':
          if (this.peek(1).type === 'identifier') {
            const fn = this.parseFunction();
            return { type: 'FunctionDecl', fn, span: fn.span };
          }
          break; // anonymous function expression statement — falls through to expression parsing
        case 'SURVIVAL': {
          this.next();
          if (this.functionDepth === 0) throw this.error(t, 'Survival (return) can only be used inside an Algorithm.', 'Use Blackout to end the whole program.');
          if (this.peek().type === 'newline' || this.peek().type === 'eof') return { type: 'Return', value: null, span: t.span };
          const value = this.parseExpression();
          return { type: 'Return', value, span: mergeSpans(t.span, value.span) };
        }
        case 'PLUG_IN_BABY': {
          this.next();
          const mod = this.expect('string', 'a module name in quotes', 'Example: Plug In Baby "The Resistance"');
          return { type: 'Import', module: mod.value, span: mergeSpans(t.span, mod.span) };
        }
        case 'SAVE_ME':
          return this.parseTry();
        case 'APOCALYPSE_PLEASE': {
          this.next();
          const value = this.parseExpression();
          return { type: 'Throw', value, span: mergeSpans(t.span, value.span) };
        }
        case 'BLACKOUT':
          this.next();
          return { type: 'Halt', span: t.span };
        case 'UNDISCLOSED_DESIRES':
          throw new MuseError('E_PERMISSION', "'Undisclosed Desires' is reserved for private fields and is not available in Exogenesis 1.0.", t.span, 'Remove it; every variable is already private to its scope.');
        case 'FOLLOW_ME':
          throw this.error(t, "'Follow Me' needs something to assign to on its left.", 'Example: x Follow Me 10');
        default:
          break;
      }
    }
    // Expression or assignment statement.
    const expr = this.parseExpression();
    if (this.isKw('FOLLOW_ME')) {
      const op = this.next();
      if (expr.type !== 'Identifier' && expr.type !== 'Index') {
        throw this.error(op, 'Only variables, array elements and dictionary entries can be assigned with Follow Me.');
      }
      const value = this.parseExpression();
      return { type: 'Assign', target: expr, value, span: mergeSpans(expr.span, value.span) };
    }
    if (!this.options.repl && expr.type !== 'Call') {
      throw new MuseError(
        'E_SYNTAX',
        'This expression is computed but never used.',
        expr.span,
        'Print it with Showbiz, store it with New Born … Follow Me, or call a function.',
      );
    }
    return { type: 'ExprStmt', expr, span: expr.span };
  }

  private parseDeclaration(): A.VarDecl {
    const kwTok = this.next();
    const kind = kwTok.value === 'NEW_BORN' ? 'mutable' : kwTok.value === 'BIG_FREEZE' ? 'constant' : 'global';
    const name = this.expectName('a variable name');
    let init: A.Expr | null = null;
    if (this.isKw('FOLLOW_ME')) {
      this.next();
      init = this.parseExpression();
    } else if (kind === 'constant') {
      throw this.error(this.peek(), `The constant '${name.value}' needs a value.`, `Write: Big Freeze ${name.value} Follow Me <value>`);
    }
    return { type: 'VarDecl', kind, name: name.value, nameSpan: name.span, init, span: mergeSpans(kwTok.span, (init ?? name).span) };
  }

  private parseTarget(opener: Token): A.AssignTarget {
    const expr = this.parsePostfix();
    if (expr.type !== 'Identifier' && expr.type !== 'Index') {
      throw new MuseError('E_SYNTAX', `${entry(opener.value).title} needs a variable, array element or dictionary entry.`, expr.span);
    }
    return expr;
  }

  private parsePrint(): A.PrintStmt {
    const t = this.next();
    const args: A.Expr[] = [];
    if (this.peek().type !== 'newline' && this.peek().type !== 'eof') {
      args.push(this.parseExpression());
      while (this.peek().type === 'comma') {
        this.next();
        args.push(this.parseExpression());
      }
    }
    const last = args[args.length - 1];
    return { type: 'Print', args, span: last ? mergeSpans(t.span, last.span) : t.span };
  }

  private parseIf(): A.IfStmt {
    const start = this.next();
    const branches: A.IfBranch[] = [];
    const condition = this.parseExpression();
    const body = this.parseBlock(start, ['UNNATURAL_SELECTION', 'DEFECTOR', 'TAKE_A_BOW']);
    branches.push({ condition, body, span: mergeSpans(start.span, condition.span) });
    let otherwise: A.Stmt[] | null = null;
    while (this.isKw('UNNATURAL_SELECTION')) {
      const elif = this.next();
      const c = this.parseExpression();
      const b = this.parseBlock(start, ['UNNATURAL_SELECTION', 'DEFECTOR', 'TAKE_A_BOW']);
      branches.push({ condition: c, body: b, span: mergeSpans(elif.span, c.span) });
    }
    if (this.isKw('DEFECTOR')) {
      this.next();
      otherwise = this.parseBlock(start, ['TAKE_A_BOW']);
      if (!this.isKw('TAKE_A_BOW')) throw this.error(this.peek(), 'Defector must be the last branch.');
    }
    const end = this.expectKw('TAKE_A_BOW');
    return { type: 'If', branches, otherwise, span: mergeSpans(start.span, end.span) };
  }

  private parseFor(): A.ForRangeStmt | A.ForEachStmt {
    const start = this.next();
    const name = this.expectName('a loop variable');
    this.expectKw('FOLLOW_ME', `Write: Time Is Running Out ${name.value} Follow Me 1, 10`);
    const first = this.parseExpression();
    let end: A.Expr | null = null;
    let step: A.Expr | null = null;
    if (this.peek().type === 'comma') {
      this.next();
      end = this.parseExpression();
      if (this.peek().type === 'comma') {
        this.next();
        step = this.parseExpression();
      }
    }
    this.loopDepth++;
    const body = this.parseBlock(start, ['TAKE_A_BOW']);
    this.loopDepth--;
    const close = this.next();
    const span = mergeSpans(start.span, close.span);
    if (end) return { type: 'ForRange', variable: name.value, start: first, end, step, body, span };
    return { type: 'ForEach', variable: name.value, iterable: first, body, span };
  }

  private parseFunction(): A.FunctionExpr {
    const start = this.next(); // Algorithm
    let name: string | null = null;
    if (this.peek().type === 'identifier') name = this.next().value;
    else if (this.peek().type === 'keyword' && this.peek(1).type === 'lparen') this.expectName('a function name');
    this.expect('lparen', "'(' to start the parameter list", 'Example: Algorithm greet(name)');
    const params: A.Param[] = [];
    this.skipNewlines();
    if (this.peek().type !== 'rparen') {
      for (;;) {
        this.skipNewlines();
        const p = this.expectName('a parameter name');
        if (params.some((q) => q.name === p.value)) throw this.error(p, `Parameter '${p.value}' is listed twice.`);
        params.push({ name: p.value, span: p.span });
        this.skipNewlines();
        if (this.peek().type === 'comma') {
          this.next();
          continue;
        }
        break;
      }
    }
    this.expect('rparen', "')' to close the parameter list");
    const savedLoop = this.loopDepth;
    this.loopDepth = 0;
    this.functionDepth++;
    const body = this.parseBlock(start, ['TAKE_A_BOW']);
    this.functionDepth--;
    this.loopDepth = savedLoop;
    const end = this.next();
    return { type: 'Function', name, params, body, span: mergeSpans(start.span, end.span) };
  }

  private parseTry(): A.TryStmt {
    const start = this.next();
    const body = this.parseBlock(start, ['MERCY', 'AFTERMATH', 'TAKE_A_BOW']);
    let catchName: string | null = null;
    let handler: A.Stmt[] | null = null;
    let finalizer: A.Stmt[] | null = null;
    if (this.isKw('MERCY')) {
      this.next();
      if (this.peek().type !== 'newline') catchName = this.expectName('the error variable').value;
      handler = this.parseBlock(start, ['AFTERMATH', 'TAKE_A_BOW']);
    }
    if (this.isKw('AFTERMATH')) {
      this.next();
      finalizer = this.parseBlock(start, ['TAKE_A_BOW']);
    }
    if (!handler && !finalizer) {
      throw this.error(this.peek(), 'Save Me needs a Mercy (catch) or Aftermath (finally) section.', 'Add "Mercy error" followed by the code that handles the error.');
    }
    const end = this.expectKw('TAKE_A_BOW');
    return { type: 'Try', body, catchName, handler, finalizer, span: mergeSpans(start.span, end.span) };
  }

  // ───────────────────────────── expressions ─────────────────────────────

  parseExpression(minPrec = 0): A.Expr {
    let left = this.parsePrefix();
    for (;;) {
      // Inside parentheses/brackets, operators may continue on the next line.
      if (this.groupDepth > 0 && this.peek().type === 'newline') {
        let k = 0;
        while (this.peek(k).type === 'newline') k++;
        const after = this.peek(k);
        if (after.type === 'keyword' && BINARY_OPS.has(after.value)) this.skipNewlines();
      }
      const t = this.peek();
      if (t.type !== 'keyword') break;
      const op = BINARY_OPS.get(t.value);
      if (!op || op.precedence < minPrec) break;
      this.next();
      const nextMin = op.associativity === 'right' ? op.precedence : op.precedence + 1;
      if (this.groupDepth > 0) this.skipNewlines();
      const right = this.parseExpression(nextMin);
      const span = mergeSpans(left.span, right.span);
      if (op.op === 'and' || op.op === 'or') {
        left = { type: 'Logical', op: op.op, opTitle: op.title, left, right, span, opSpan: t.span };
      } else {
        left = { type: 'Binary', op: op.op as A.BinaryExpr['op'], opTitle: op.title, left, right, span, opSpan: t.span };
      }
    }
    return left;
  }

  private parsePrefix(): A.Expr {
    const t = this.peek();
    if (t.type === 'keyword') {
      const pre = PREFIX_OPS.get(t.value);
      if (pre) {
        this.next();
        const prec = pre.prefixPrecedence ?? pre.precedence;
        const operand = this.parseExpression(prec);
        const op = pre.prefixOp ?? (pre.op as A.UnaryExpr['op']);
        return { type: 'Unary', op, opTitle: pre.title, operand, span: mergeSpans(t.span, operand.span) };
      }
    }
    return this.parsePower();
  }

  /** power = postfix [ "Hyper Music" unary ] — handled by the Pratt loop; this parses the postfix operand. */
  private parsePower(): A.Expr {
    return this.parsePostfix();
  }

  private parsePostfix(): A.Expr {
    let expr = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t.type === 'lparen') {
        this.next();
        const args = this.parseList('rparen', "')'");
        const end = this.next();
        expr = { type: 'Call', callee: expr, args, span: mergeSpans(expr.span, end.span) };
      } else if (t.type === 'lbracket') {
        this.next();
        this.groupDepth++;
        this.skipNewlines();
        const index = this.parseExpression();
        this.skipNewlines();
        this.groupDepth--;
        const end = this.expect('rbracket', "']' to close the index");
        expr = { type: 'Index', object: expr, index, span: mergeSpans(expr.span, end.span) };
      } else {
        return expr;
      }
    }
  }

  /** Comma-separated expressions up to (not including) the closing token. */
  private parseList(close: 'rparen' | 'rbracket', closeText: string): A.Expr[] {
    this.groupDepth++;
    const items: A.Expr[] = [];
    this.skipNewlines();
    if (this.peek().type !== close) {
      for (;;) {
        this.skipNewlines();
        items.push(this.parseExpression());
        this.skipNewlines();
        if (this.peek().type === 'comma') {
          this.next();
          this.skipNewlines();
          continue;
        }
        break;
      }
    }
    this.groupDepth--;
    if (this.peek().type !== close) {
      throw this.error(this.peek(), `Expected ',' or ${closeText} but found ${this.describe(this.peek())}.`);
    }
    return items;
  }

  private parsePrimary(): A.Expr {
    const t = this.peek();
    switch (t.type) {
      case 'number':
        this.next();
        return { type: 'Number', value: t.num!, span: t.span };
      case 'string':
        this.next();
        return { type: 'String', value: t.value, span: t.span };
      case 'identifier':
        this.next();
        return { type: 'Identifier', name: t.value, span: t.span };
      case 'lbracket': {
        this.next();
        const elements = this.parseList('rbracket', "']'");
        const end = this.next();
        return { type: 'Array', elements, span: mergeSpans(t.span, end.span) };
      }
      case 'lparen': {
        this.next();
        this.groupDepth++;
        this.skipNewlines();
        const inner = this.parseExpression();
        this.skipNewlines();
        this.groupDepth--;
        const end = this.expect('rparen', "')' to close the parentheses");
        return { ...inner, span: mergeSpans(t.span, end.span) };
      }
      case 'keyword': {
        switch (t.value) {
          case 'BLISS':
            this.next();
            return { type: 'Boolean', value: true, span: t.span };
          case 'DEAD_INSIDE':
            this.next();
            return { type: 'Boolean', value: false, span: t.span };
          case 'THE_VOID':
            this.next();
            return { type: 'Void', span: t.span };
          case 'ALGORITHM': {
            const fn = this.parseFunction();
            if (fn.name !== null) throw new MuseError('E_SYNTAX', 'A named Algorithm cannot be used inside an expression.', fn.span, 'Declare it on its own line, or remove the name.');
            return fn;
          }
          default:
            if (BUILTIN_IDS.has(t.value)) {
              this.next();
              return { type: 'Builtin', id: t.value, title: entry(t.value).title, span: t.span };
            }
            if (BINARY_OPS.has(t.value)) {
              throw this.error(t, `${this.describe(t)} needs a value on its left.`);
            }
            throw this.error(t, `${this.describe(t)} cannot be used as a value here.`, entry(t.value).category === 'control-flow' || entry(t.value).category === 'statement' ? 'It must start its own line.' : undefined);
        }
      }
      case 'newline':
      case 'eof':
        throw this.error(t, `Expected a value but reached ${this.describe(t)}.`, 'An operator or keyword is missing its right-hand side.');
      default:
        throw this.error(t, `Expected a value but found ${this.describe(t)}.`);
    }
  }
}

export function parse(source: string, options: ParseOptions = {}): A.Program {
  const tokens = tokenize(source);
  return new Parser(tokens, options).parseProgram();
}
