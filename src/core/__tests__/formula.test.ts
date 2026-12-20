import { describe, expect, it } from 'vitest';
import {
  collectIdentifiers,
  FormulaError,
  parseFormula,
  tokenizeFormula,
} from '../formula';

describe('formula language', () => {
  it('tokenises identifiers, numbers and operators', () => {
    const tokens = tokenizeFormula('(EBITDA_STD / REVENUE) * 100 + 0.5');
    expect(tokens.map((token) => token.type)).toEqual([
      'LPAREN',
      'IDENTIFIER',
      'SLASH',
      'IDENTIFIER',
      'RPAREN',
      'STAR',
      'NUMBER',
      'PLUS',
      'NUMBER',
      'EOF',
    ]);
    expect(collectIdentifiers('EBITDA_STD / REVENUE * 100')).toEqual([
      'EBITDA_STD',
      'REVENUE',
    ]);
  });

  it('gives multiplication and unary minus the expected precedence', () => {
    expect(parseFormula('1 + 2 * 3')).toEqual({
      type: 'binary',
      operator: '+',
      left: { type: 'number', value: 1 },
      right: {
        type: 'binary',
        operator: '*',
        left: { type: 'number', value: 2 },
        right: { type: 'number', value: 3 },
      },
    });
    expect(parseFormula('-REVENUE + 10').type).toBe('binary');
  });

  it('rejects unsafe, misspelled and incomplete expressions', () => {
    for (const expression of [
      'REVENUE +',
      'REVENUE / / 2',
      '(REVENUE + DEPRECIATION',
      'REVENUE; PROCESS.exit()',
      'REVENUE.value',
      '1.2.3 + 4',
      '',
    ]) {
      expect(() => parseFormula(expression), expression).toThrow(FormulaError);
    }
  });

  it('positions syntax errors so the editor can point at them', () => {
    try {
      parseFormula('REVENUE + )');
      throw new Error('Expected parseFormula to throw.');
    } catch (error) {
      expect(error).toBeInstanceOf(FormulaError);
      expect((error as FormulaError).position).toBe(10);
    }
  });
});
