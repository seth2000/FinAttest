import { describe, expect, it } from 'vitest';
import { dataset, validateDataset } from '../dataset';
import type { Dataset, FactVersion } from '../types';

function clone(): Dataset {
  return structuredClone(dataset);
}

function findFact(data: Dataset, logicalId: string, version: number): FactVersion {
  const fact = data.facts.find(
    (candidate) => candidate.logicalId === logicalId && candidate.version === version,
  );
  if (!fact) throw new Error(`Missing fixture fact ${logicalId} v${version}.`);
  return fact;
}

describe('data pack integrity', () => {
  it('has no structural errors', () => {
    expect(validateDataset(dataset)).toEqual([]);
  });

  it('rejects a byte-identical filing as independent evidence', () => {
    const data = clone();
    const fact = findFact(data, 'EVT_MRDN_FY2026:OPERATING_PROFIT', 1);
    fact.observations.push({
      ...fact.observations[0],
      filingId: 'FIL_MRDN_ASX_RELEASE',
    });
    const errors = validateDataset(data);
    expect(errors.some((error) => error.includes('byte-identical duplicate'))).toBe(true);
  });

  it('rejects a revision without a change note and with a repeated value', () => {
    const data = clone();
    const fact = findFact(data, 'EVT_CFF_FY2025:REVENUE', 2);
    delete fact.changeNote;
    fact.observations[0].amount = 4820;
    const errors = validateDataset(data);
    expect(errors.some((error) => error.includes('needs a change note'))).toBe(true);
    expect(errors.some((error) => error.includes('repeats the previous primary amount'))).toBe(
      true,
    );
  });

  it('rejects an unknown formula identifier before any evaluation', () => {
    const data = clone();
    data.formulas[0].expression = 'OPERATING_PROFIT + MAGIC_ADD_BACK';
    const errors = validateDataset(data);
    expect(errors.some((error) => error.includes('MAGIC_ADD_BACK'))).toBe(true);
  });

  it('detects a formula cycle', () => {
    const data = clone();
    data.formulas.push({
      ...data.formulas[0],
      id: 'LOOP_A',
      expression: 'LOOP_B + 1',
      order: 9,
    });
    data.formulas.push({
      ...data.formulas[0],
      id: 'LOOP_B',
      expression: 'LOOP_A + 1',
      order: 10,
    });
    const errors = validateDataset(data);
    expect(errors.some((error) => error.includes('Formula dependency cycle'))).toBe(true);
  });

  it('rejects an observation published after the fact version became known', () => {
    const data = clone();
    const fact = findFact(data, 'EVT_MRDN_FY2026:REVENUE', 1);
    fact.knownFrom = '2026-08-18T12:00:00Z';
    const errors = validateDataset(data);
    expect(errors.some((error) => error.includes('was not public'))).toBe(true);
  });
});
