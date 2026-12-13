import type { Value } from './values.js';

export interface Binding {
  value: Value;
  constant: boolean;
}

/**
 * Lexical scope. Each block (and each loop iteration) gets its own
 * Environment. Lookups walk outward through the parent chain.
 */
export class Environment {
  readonly vars = new Map<string, Binding>();

  constructor(
    readonly parent: Environment | null,
    readonly label: string = 'block',
  ) {}

  /** Find the environment that holds `name`. */
  resolve(name: string): Environment | null {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let env: Environment | null = this;
    while (env) {
      if (env.vars.has(name)) return env;
      env = env.parent;
    }
    return null;
  }

  lookup(name: string): Binding | undefined {
    return this.resolve(name)?.vars.get(name);
  }

  declare(name: string, value: Value, constant: boolean): void {
    this.vars.set(name, { value, constant });
  }

  hasOwn(name: string): boolean {
    return this.vars.has(name);
  }

  root(): Environment {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let env: Environment = this;
    while (env.parent) env = env.parent;
    return env;
  }

  /** All names visible from here, innermost first (for suggestions and the debugger). */
  visibleNames(): string[] {
    const names: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let env: Environment | null = this;
    while (env) {
      for (const k of env.vars.keys()) if (!names.includes(k)) names.push(k);
      env = env.parent;
    }
    return names;
  }
}
