export type FormulaTokenType =
  | 'NUMBER'
  | 'IDENTIFIER'
  | 'PLUS'
  | 'MINUS'
  | 'STAR'
  | 'SLASH'
  | 'LPAREN'
  | 'RPAREN'
  | 'EOF';

export interface FormulaToken {
  type: FormulaTokenType;
  value: string;
  start: number;
  end: number;
}

export type FormulaNode =
  | { type: 'number'; value: number }
  | { type: 'identifier'; name: string }
  | { type: 'unary'; operator: '+' | '-'; operand: FormulaNode }
  | {
      type: 'binary';
      operator: '+' | '-' | '*' | '/';
      left: FormulaNode;
      right: FormulaNode;
    };

export class FormulaError extends Error {
  readonly position: number;
  readonly detail: string;

  constructor(detail: string, position: number) {
    super(`Formula error at character ${position + 1}: ${detail}`);
    this.name = 'FormulaError';
    this.position = position;
    this.detail = detail;
  }
}

const SINGLE_CHAR_TOKENS: Record<string, FormulaTokenType> = {
  '+': 'PLUS',
  '-': 'MINUS',
  '*': 'STAR',
  '/': 'SLASH',
  '(': 'LPAREN',
  ')': 'RPAREN',
};

/**
 * Tokenises the deliberately small formula language. There is no eval, property
 * access, function call, string literal, or any other route to host execution.
 */
export function tokenizeFormula(input: string): FormulaToken[] {
  const tokens: FormulaToken[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      const start = index;
      let dotCount = 0;
      while (index < input.length && /[0-9.]/.test(input[index])) {
        if (input[index] === '.') dotCount += 1;
        index += 1;
      }
      const value = input.slice(start, index);
      if (dotCount > 1 || value === '.' || Number.isNaN(Number(value))) {
        throw new FormulaError(`"${value}" is not a valid number.`, start);
      }
      tokens.push({ type: 'NUMBER', value, start, end: index });
      continue;
    }

    if (/[A-Za-z_]/.test(char)) {
      const start = index;
      while (index < input.length && /[A-Za-z0-9_]/.test(input[index])) index += 1;
      tokens.push({ type: 'IDENTIFIER', value: input.slice(start, index), start, end: index });
      continue;
    }

    const single = SINGLE_CHAR_TOKENS[char];
    if (single) {
      tokens.push({ type: single, value: char, start: index, end: index + 1 });
      index += 1;
      continue;
    }

    throw new FormulaError(`Unexpected character "${char}".`, index);
  }

  tokens.push({ type: 'EOF', value: '', start: input.length, end: input.length });
  return tokens;
}

class FormulaParser {
  private index = 0;

  constructor(private readonly tokens: FormulaToken[]) {}

  parse(): FormulaNode {
    if (this.peek().type === 'EOF') {
      throw new FormulaError('The formula is empty.', 0);
    }
    const node = this.parseAdditive();
    if (this.peek().type !== 'EOF') {
      throw new FormulaError(`Unexpected "${this.peek().value}".`, this.peek().start);
    }
    return node;
  }

  private peek(): FormulaToken {
    return this.tokens[this.index];
  }

  private take(): FormulaToken {
    const token = this.tokens[this.index];
    this.index += 1;
    return token;
  }

  private parseAdditive(): FormulaNode {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'PLUS' || this.peek().type === 'MINUS') {
      const operator = this.take().value as '+' | '-';
      const right = this.parseMultiplicative();
      left = { type: 'binary', operator, left, right };
    }
    return left;
  }

  private parseMultiplicative(): FormulaNode {
    let left = this.parseUnary();
    while (this.peek().type === 'STAR' || this.peek().type === 'SLASH') {
      const operator = this.take().value as '*' | '/';
      const right = this.parseUnary();
      left = { type: 'binary', operator, left, right };
    }
    return left;
  }

  private parseUnary(): FormulaNode {
    if (this.peek().type === 'PLUS' || this.peek().type === 'MINUS') {
      const operator = this.take().value as '+' | '-';
      return { type: 'unary', operator, operand: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): FormulaNode {
    const token = this.peek();

    if (token.type === 'NUMBER') {
      this.take();
      return { type: 'number', value: Number(token.value) };
    }

    if (token.type === 'IDENTIFIER') {
      this.take();
      return { type: 'identifier', name: token.value };
    }

    if (token.type === 'LPAREN') {
      this.take();
      const node = this.parseAdditive();
      if (this.peek().type !== 'RPAREN') {
        throw new FormulaError('Expected a closing ")" here.', this.peek().start);
      }
      this.take();
      return node;
    }

    if (token.type === 'EOF') {
      throw new FormulaError('The formula ends before an operand.', token.start);
    }

    throw new FormulaError(`Expected a number, identifier or "(" but found "${token.value}".`, token.start);
  }
}

export function parseFormula(input: string): FormulaNode {
  return new FormulaParser(tokenizeFormula(input)).parse();
}

export function collectIdentifiers(input: string): string[] {
  const seen = new Set<string>();
  const identifiers: string[] = [];
  for (const token of tokenizeFormula(input)) {
    if (token.type === 'IDENTIFIER' && !seen.has(token.value)) {
      seen.add(token.value);
      identifiers.push(token.value);
    }
  }
  return identifiers;
}

export function collectAstIdentifiers(node: FormulaNode, into = new Set<string>()): Set<string> {
  if (node.type === 'identifier') {
    into.add(node.name);
  } else if (node.type === 'unary') {
    collectAstIdentifiers(node.operand, into);
  } else if (node.type === 'binary') {
    collectAstIdentifiers(node.left, into);
    collectAstIdentifiers(node.right, into);
  }
  return into;
}
