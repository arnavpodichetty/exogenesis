import type * as A from '../ast/ast.js';
import type { Diagnostic } from '../errors/errors.js';
import { MODULES, errorTheme } from '../registry/registry.js';

/**
 * Static checks that do not need execution:
 *  - Dead Star: unreachable statements after a terminating statement.
 *  - Isolated System: Plug In Baby naming an unknown module.
 */
export function analyze(program: A.Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  const dead = errorTheme('W_UNREACHABLE');
  const imp = errorTheme('E_IMPORT');

  const terminates = (s: A.Stmt): boolean =>
    s.type === 'Return' || s.type === 'Break' || s.type === 'Continue' || s.type === 'Throw' || s.type === 'Halt';

  const block = (stmts: A.Stmt[]): void => {
    let ended: A.Stmt | null = null;
    for (const s of stmts) {
      if (ended) {
        out.push({
          severity: 'warning',
          code: dead.code,
          title: dead.title,
          name: dead.name,
          message: 'This code can never run.',
          span: s.span,
          hint: `It comes after a statement on line ${ended.span.line} that always leaves the block.`,
        });
        break;
      }
      stmt(s);
      if (terminates(s)) ended = s;
    }
  };

  const expr = (e: A.Expr | null): void => {
    if (!e) return;
    switch (e.type) {
      case 'Function':
        block(e.body);
        break;
      case 'Binary':
      case 'Logical':
        expr(e.left);
        expr(e.right);
        break;
      case 'Unary':
        expr(e.operand);
        break;
      case 'Call':
        expr(e.callee);
        e.args.forEach(expr);
        break;
      case 'Index':
        expr(e.object);
        expr(e.index);
        break;
      case 'Array':
        e.elements.forEach(expr);
        break;
      default:
        break;
    }
  };

  const stmt = (s: A.Stmt): void => {
    switch (s.type) {
      case 'If':
        s.branches.forEach((b) => {
          expr(b.condition);
          block(b.body);
        });
        if (s.otherwise) block(s.otherwise);
        break;
      case 'While':
        expr(s.condition);
        block(s.body);
        break;
      case 'Loop':
        block(s.body);
        break;
      case 'ForRange':
      case 'ForEach':
        block(s.body);
        break;
      case 'FunctionDecl':
        block(s.fn.body);
        break;
      case 'Try':
        block(s.body);
        if (s.handler) block(s.handler);
        if (s.finalizer) block(s.finalizer);
        break;
      case 'Import':
        if (!MODULES.includes(s.module)) {
          out.push({
            severity: 'error',
            code: imp.code,
            title: imp.title,
            name: imp.name,
            message: `'${s.module}' is not an approved standard library module.`,
            span: s.span,
            hint: `Approved modules: ${MODULES.map((m) => `"${m}"`).join(', ')}.`,
          });
        }
        break;
      case 'VarDecl':
        expr(s.init);
        break;
      case 'Assign':
        expr(s.value);
        break;
      case 'Print':
        s.args.forEach(expr);
        break;
      case 'Return':
        expr(s.value);
        break;
      case 'Throw':
        expr(s.value);
        break;
      case 'ExprStmt':
        expr(s.expr);
        break;
      default:
        break;
    }
  };

  block(program.body);
  return out;
}
