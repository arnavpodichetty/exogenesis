import type { Span } from '../errors/errors.js';
import type { BinaryOpName, UnaryOpName } from '../registry/types.js';

export interface Program {
  type: 'Program';
  body: Stmt[];
  span: Span;
}

// ───────────────────────────── Expressions ─────────────────────────────

export type Expr =
  | NumberLiteral
  | StringLiteral
  | BooleanLiteral
  | VoidLiteral
  | Identifier
  | BuiltinRef
  | ArrayLiteral
  | BinaryExpr
  | LogicalExpr
  | UnaryExpr
  | CallExpr
  | IndexExpr
  | FunctionExpr;

export interface NumberLiteral { type: 'Number'; value: number; span: Span }
export interface StringLiteral { type: 'String'; value: string; span: Span }
export interface BooleanLiteral { type: 'Boolean'; value: boolean; span: Span }
export interface VoidLiteral { type: 'Void'; span: Span }
export interface Identifier { type: 'Identifier'; name: string; span: Span }
/** A standard library function referenced by its title, e.g. `Megalomania`. */
export interface BuiltinRef { type: 'Builtin'; id: string; title: string; span: Span }
export interface ArrayLiteral { type: 'Array'; elements: Expr[]; span: Span }
export interface BinaryExpr {
  type: 'Binary';
  op: Exclude<BinaryOpName, 'and' | 'or'>;
  opTitle: string;
  left: Expr;
  right: Expr;
  span: Span;
  opSpan: Span;
}
export interface LogicalExpr { type: 'Logical'; op: 'and' | 'or'; opTitle: string; left: Expr; right: Expr; span: Span; opSpan: Span }
export interface UnaryExpr { type: 'Unary'; op: UnaryOpName; opTitle: string; operand: Expr; span: Span }
export interface CallExpr { type: 'Call'; callee: Expr; args: Expr[]; span: Span }
export interface IndexExpr { type: 'Index'; object: Expr; index: Expr; span: Span }
export interface FunctionExpr { type: 'Function'; name: string | null; params: Param[]; body: Stmt[]; span: Span }
export interface Param { name: string; span: Span }

// ───────────────────────────── Statements ─────────────────────────────

export type Stmt =
  | PreludeStmt
  | VarDecl
  | AssignStmt
  | DeleteStmt
  | StepStmt
  | PrintStmt
  | IfStmt
  | WhileStmt
  | LoopStmt
  | ForRangeStmt
  | ForEachStmt
  | BreakStmt
  | ContinueStmt
  | FunctionDecl
  | ReturnStmt
  | ImportStmt
  | TryStmt
  | ThrowStmt
  | HaltStmt
  | ExprStmt;

export interface PreludeStmt { type: 'Prelude'; span: Span }
export interface VarDecl { type: 'VarDecl'; kind: 'mutable' | 'constant' | 'global'; name: string; nameSpan: Span; init: Expr | null; span: Span }
export type AssignTarget = Identifier | IndexExpr;
export interface AssignStmt { type: 'Assign'; target: AssignTarget; value: Expr; span: Span }
export interface DeleteStmt { type: 'Delete'; name: string; span: Span }
export interface StepStmt { type: 'Step'; delta: 1 | -1; target: AssignTarget; span: Span }
export interface PrintStmt { type: 'Print'; args: Expr[]; span: Span }
export interface IfBranch { condition: Expr; body: Stmt[]; span: Span }
export interface IfStmt { type: 'If'; branches: IfBranch[]; otherwise: Stmt[] | null; span: Span }
export interface WhileStmt { type: 'While'; condition: Expr; body: Stmt[]; span: Span }
export interface LoopStmt { type: 'Loop'; body: Stmt[]; span: Span }
export interface ForRangeStmt { type: 'ForRange'; variable: string; start: Expr; end: Expr; step: Expr | null; body: Stmt[]; span: Span }
export interface ForEachStmt { type: 'ForEach'; variable: string; iterable: Expr; body: Stmt[]; span: Span }
export interface BreakStmt { type: 'Break'; span: Span }
export interface ContinueStmt { type: 'Continue'; span: Span }
export interface FunctionDecl { type: 'FunctionDecl'; fn: FunctionExpr; span: Span }
export interface ReturnStmt { type: 'Return'; value: Expr | null; span: Span }
export interface ImportStmt { type: 'Import'; module: string; span: Span }
export interface TryStmt {
  type: 'Try';
  body: Stmt[];
  catchName: string | null;
  handler: Stmt[] | null;
  finalizer: Stmt[] | null;
  span: Span;
}
export interface ThrowStmt { type: 'Throw'; value: Expr; span: Span }
export interface HaltStmt { type: 'Halt'; span: Span }
export interface ExprStmt { type: 'ExprStmt'; expr: Expr; span: Span }

export type Node = Program | Expr | Stmt;
