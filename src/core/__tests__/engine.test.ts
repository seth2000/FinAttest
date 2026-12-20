import { describe, expect, it } from 'vitest';
import { canonicalFilingIds, dataset, validateDataset } from '../dataset';
import {
  compileView,
  comparePair,
  evaluateDraftFormula,
  UNIT_MULTIPLIER,
} from '../engine';
import type {
  CompanyView,
  CompiledView,
  Dataset,
  FactVersion,
  MetricResult,
} from '../types';

const currentAt = dataset.manifest.presets.find((preset) => preset.id === 'current')!.at;
const preRevisionAt = dataset.manifest.presets.find(
  (preset) => preset.id === 'pre-revision',
)!.at;

function clone(): Dataset {
  return structuredClone(dataset);
}

function company(view: CompiledView, id: string): CompanyView {
  const found = view.companies.find((candidate) => candidate.company.id === id);
  if (!found) throw new Error(`Missing company ${id}.`);
  return found;
}

function findFact(
  data: Dataset,
  logicalId: string,
  version: number,
): FactVersion {
  const fact = data.facts.find(
    (candidate) => candidate.logicalId === logicalId && candidate.version === version,
  );
  if (!fact) throw new Error(`Missing fact ${logicalId} v${version}.`);
  return fact;
}

describe('reporting events and duplicate filings', () => {
  it('counts an issuer once and collapses a byte-identical exchange copy', () => {
    const view = compileView(dataset, currentAt);
    expect(view.stats).toMatchObject({
      companies: 4,
      listings: 7,
      totalFilings: 8,
      knownFilings: 8,
      activeFilings: 7,
      duplicatesSkipped: 1,
      reportingEvents: 4,
      factsKnown: 18,
      corroboratedFacts: 10,
      singleSourceFacts: 7,
      conflictedFacts: 1,
    });

    const canonical = canonicalFilingIds(dataset);
    expect(canonical.get('FIL_MRDN_ASX_RELEASE')).toBe('FIL_MRDN_AR26');
    expect(canonical.get('FIL_MRDN_AR26')).toBe('FIL_MRDN_AR26');

    const meridian = company(view, 'GRP_MRDN');
    expect(meridian.listings).toHaveLength(4);
    const copy = meridian.filings.find((filing) => filing.id === 'FIL_MRDN_ASX_RELEASE');
    expect(copy).toMatchObject({ corpus: 'DUPLICATE', duplicateOf: 'FIL_MRDN_AR26' });

    const operatingProfit = meridian.facts.find((fact) => fact.item === 'OPERATING_PROFIT')!;
    expect(operatingProfit.evidence.observations).toHaveLength(2);
    expect(
      operatingProfit.evidence.observations.some(
        (observation) => observation.filing.id === 'FIL_MRDN_ASX_RELEASE',
      ),
    ).toBe(false);
    expect(operatingProfit.primary.filing.id).toBe('FIL_MRDN_20F');
    expect(operatingProfit.corroborations[0].filing.id).toBe('FIL_MRDN_AR26');
    expect(operatingProfit.evidence.grade).toBe('A');
  });
});

describe('versioned EBITDA and evidence gates', () => {
  it('reconstructs standardised EBITDA without adding back impairment', () => {
    const view = compileView(dataset, currentAt);
    const meridian = company(view, 'GRP_MRDN');

    expect(meridian.derived.EBITDA_STD).toMatchObject({
      status: 'OK',
      metricId: 'EBITDA_STD',
      version: '2.0.0',
      grade: 'A',
      currency: 'USD',
    });
    expect(meridian.derived.EBITDA_STD.value).toBeCloseTo(972 * UNIT_MULTIPLIER, 5);
    expect(meridian.derived.EBITDA_STD.expression).toBe(
      'OPERATING_PROFIT + DEPRECIATION + AMORTISATION',
    );
    expect(meridian.derived.EBITDA_STD.leaves.map((leaf) => leaf.item).sort()).toEqual([
      'AMORTISATION',
      'DEPRECIATION',
      'OPERATING_PROFIT',
    ]);
    expect(meridian.derived.EBITDA_STD.value).not.toBeCloseTo(1067 * UNIT_MULTIPLIER, 5);
    expect(meridian.derived.EBITDA_MARGIN.value).toBeCloseTo((972 / 2740) * 100, 8);
    expect(meridian.derived.EBITDA_MARGIN.grade).toBe('A');
    expect(meridian.derived.GROSS_MARGIN.status).toBe('NOT_APPLICABLE');
    expect(meridian.derived.GROSS_MARGIN.reasons).toContain('EXPENSE_VIEW_NOT_APPLICABLE');
  });

  it('uses revised inputs and labels the weaker single-source evidence', () => {
    const view = compileView(dataset, currentAt);
    const cedar = company(view, 'GRP_CFF');
    const ebitda = cedar.derived.EBITDA_STD;

    expect(ebitda.status).toBe('OK');
    expect(ebitda.value).toBeCloseTo(957 * UNIT_MULTIPLIER, 5);
    expect(ebitda.grade).toBe('B');
    expect(ebitda.evidenceStatus).toBe('SINGLE_SOURCE');
    expect(cedar.derived.EBITDA_MARGIN.value).toBeCloseTo((957 / 4836) * 100, 8);
    expect(cedar.derived.GROSS_MARGIN.value).toBeCloseTo((1710 / 4836) * 100, 8);

    const revenue = cedar.facts.find((fact) => fact.item === 'REVENUE')!;
    expect(revenue.version).toBe(2);
    expect(revenue.amount).toBe(4836);
    expect(revenue.history).toHaveLength(2);
    expect(revenue.history[1].changeNote).toContain('rebate accrual');
    expect(cedar.checks[0].status).toBe('PASSED');
  });

  it('blocks a derived value when two active filings disagree', () => {
    const view = compileView(dataset, currentAt);
    const kanso = company(view, 'GRP_KNS');
    const operatingProfit = kanso.facts.find((fact) => fact.item === 'OPERATING_PROFIT')!;
    const ebitda = kanso.derived.EBITDA_STD;

    expect(operatingProfit.evidence).toMatchObject({
      status: 'CONFLICT',
      grade: 'C',
    });
    expect(operatingProfit.evidence.observations).toHaveLength(2);
    expect(operatingProfit.evidence.spreadPct).toBeCloseTo((200 / 21800) * 100, 10);
    expect(ebitda.status).toBe('BLOCKED');
    expect(ebitda.value).toBeNull();
    expect(ebitda.grade).toBeNull();
    expect(ebitda.reasons).toContain('INPUT_CONFLICT');
    expect(ebitda.message).toContain('Operating profit');
    expect(ebitda.leaves.some((leaf) => leaf.item === 'OPERATING_PROFIT')).toBe(true);
    expect(kanso.derived.GROSS_MARGIN.status).toBe('NOT_APPLICABLE');
    expect(kanso.derived.GROSS_MARGIN.reasons).toContain('EXPENSE_VIEW_NOT_APPLICABLE');
    expect(company(view, 'GRP_CFF').derived.EBITDA_STD.grade).toBe('B');
  });

  it('returns NOT_APPLICABLE for a bank instead of forcing a corporate metric', () => {
    const view = compileView(dataset, currentAt);
    const bank = company(view, 'GRP_AURE');
    expect(bank.facts).toHaveLength(0);
    expect(bank.derived.EBITDA_STD.status).toBe('NOT_APPLICABLE');
    expect(bank.derived.EBITDA_STD.reasons).toContain('TEMPLATE_NOT_APPLICABLE');
    expect(bank.derived.EBITDA_MARGIN.status).toBe('NOT_APPLICABLE');
    expect(bank.checks[0].status).toBe('NOT_APPLICABLE');
    expect(company(view, 'GRP_MRDN').derived.EBITDA_STD.status).toBe('OK');
    expect(view.stats.usableByMetric).toEqual({
      EBITDA_STD: 2,
      EBITDA_MARGIN: 2,
      GROSS_MARGIN: 1,
    });
  });

  it('fails closed when an accounting identity fails', () => {
    const data = clone();
    findFact(data, 'EVT_CFF_FY2025:COST_OF_SALES', 1).observations[0].amount = 3200;
    expect(validateDataset(data)).toEqual([]);
    const view = compileView(data, currentAt);
    const cedar = company(view, 'GRP_CFF');
    expect(cedar.checks[0].status).toBe('FAILED');
    expect(cedar.derived.EBITDA_STD.status).toBe('BLOCKED');
    expect(cedar.derived.EBITDA_STD.reasons).toContain('VALIDATION_FAILED');
  });
});

describe('point-in-time snapshots', () => {
  it('keeps original values and hides later revisions from the earlier snapshot', () => {
    const view = compileView(dataset, preRevisionAt);
    const cedar = company(view, 'GRP_CFF');
    const ebitda = cedar.derived.EBITDA_STD;
    const revenue = cedar.facts.find((fact) => fact.item === 'REVENUE')!;

    expect(ebitda.status).toBe('OK');
    expect(ebitda.value).toBeCloseTo(941 * UNIT_MULTIPLIER, 5);
    expect(ebitda.grade).toBe('B');
    expect(revenue.version).toBe(1);
    expect(revenue.amount).toBe(4820);
    expect(revenue.history).toHaveLength(1);
    expect(JSON.stringify(view)).not.toContain('FIL_CFF_REVISION_2026');

    expect(company(view, 'GRP_MRDN').facts).toHaveLength(0);
    expect(company(view, 'GRP_MRDN').derived.EBITDA_STD.status).toBe('MISSING');
    expect(company(view, 'GRP_KNS').facts).toHaveLength(0);
    expect(company(view, 'GRP_AURE').derived.EBITDA_STD.status).toBe('NOT_APPLICABLE');
    expect(view.stats).toMatchObject({
      knownFilings: 2,
      activeFilings: 2,
      duplicatesSkipped: 0,
      factsKnown: 7,
      corroboratedFacts: 0,
      singleSourceFacts: 7,
      conflictedFacts: 0,
    });
    expect(view.stats.usableByMetric.EBITDA_STD).toBe(1);
  });

  it('recalculates the current EBITDA after the revision, a $16m change', () => {
    const oldView = compileView(dataset, preRevisionAt);
    const newView = compileView(dataset, currentAt);
    const before = company(oldView, 'GRP_CFF').derived.EBITDA_STD.value!;
    const after = company(newView, 'GRP_CFF').derived.EBITDA_STD.value!;
    expect((after - before) / UNIT_MULTIPLIER).toBe(16);
  });
});

describe('comparability reports', () => {
  it('flags basis, lease, expense-view, period and evidence differences', () => {
    const view = compileView(dataset, currentAt);
    const pair = comparePair(dataset, view, 'GRP_MRDN', 'GRP_CFF', 'EBITDA_STD');
    expect(pair.verdict).toBe('CAUTION');
    expect(pair.flags.map((flag) => flag.code)).toEqual([
      'ACCOUNTING_BASIS_DIFFERS',
      'LEASE_MODEL_DIFFERS',
      'EXPENSE_VIEW_DIFFERS',
      'PERIOD_MISALIGNED',
      'SINGLE_SOURCE_EVIDENCE',
    ]);
    expect(pair.flags.every((flag) => flag.severity === 'CAUTION')).toBe(true);
    expect(pair.left.value).toBeCloseTo(972 * UNIT_MULTIPLIER, 5);
    expect(pair.right.value).toBeCloseTo(957 * UNIT_MULTIPLIER, 5);
  });

  it('blocks a conflict, a bank mismatch and a currency comparison', () => {
    const view = compileView(dataset, currentAt);
    const withConflict = comparePair(dataset, view, 'GRP_MRDN', 'GRP_KNS', 'EBITDA_STD');
    expect(withConflict.verdict).toBe('BLOCKED');
    expect(withConflict.flags.map((flag) => flag.code)).toContain('VALUE_UNAVAILABLE');

    const withBank = comparePair(dataset, view, 'GRP_MRDN', 'GRP_AURE', 'EBITDA_STD');
    expect(withBank.verdict).toBe('BLOCKED');
    expect(withBank.flags.map((flag) => flag.code)).toEqual(
      expect.arrayContaining(['VALUE_UNAVAILABLE', 'TEMPLATE_MISMATCH']),
    );

    // Make Kanso's two operating-profit figures agree, then compare it with
    // Meridian. Both values are now usable, but they are JPY and USD.
    const data = clone();
    const fact = findFact(data, 'EVT_KNS_FY2026:OPERATING_PROFIT', 1);
    fact.observations[1].amount = 21800;
    const repaired = compileView(data, currentAt);
    expect(company(repaired, 'GRP_KNS').derived.EBITDA_STD.status).toBe('OK');
    const withYen = comparePair(data, repaired, 'GRP_MRDN', 'GRP_KNS', 'EBITDA_STD');
    expect(withYen.verdict).toBe('BLOCKED');
    expect(withYen.flags[0]).toMatchObject({
      code: 'CURRENCY_NOT_CONVERTED',
      severity: 'BLOCKER',
    });
    const marginPair = comparePair(data, repaired, 'GRP_MRDN', 'GRP_KNS', 'EBITDA_MARGIN');
    expect(marginPair.flags.some((flag) => flag.code === 'CURRENCY_NOT_CONVERTED')).toBe(false);
    expect(marginPair.flags.map((flag) => flag.code)).toContain('REVENUE_BASIS_DIFFERS');
    expect(marginPair.verdict).toBe('CAUTION');
  });

  it('can produce an aligned verdict when tracked context matches', () => {
    const view = compileView(dataset, currentAt);
    const synthetic = structuredClone(view);
    const left = company(synthetic, 'GRP_MRDN');
    const right = company(synthetic, 'GRP_CFF');
    right.event = {
      ...right.event,
      template: left.event.template,
      accountingBasis: left.event.accountingBasis,
      presentationStandard: left.event.presentationStandard,
      leaseModel: left.event.leaseModel,
      expenseView: left.event.expenseView,
      revenueBasis: left.event.revenueBasis,
      period: left.event.period,
    };
    right.derived.EBITDA_STD = {
      ...right.derived.EBITDA_STD,
      grade: 'A',
    } satisfies MetricResult;
    const aligned = comparePair(dataset, synthetic, 'GRP_MRDN', 'GRP_CFF', 'EBITDA_STD');
    expect(aligned.flags).toEqual([]);
    expect(aligned.verdict).toBe('ALIGNED');
  });
});

describe('draft formula sandbox', () => {
  it('reuses the parser and evidence gates without persisting a metric', () => {
    const view = compileView(dataset, currentAt);
    const draft = evaluateDraftFormula(dataset, view, {
      expression: 'OPERATING_PROFIT + DEPRECIATION + AMORTISATION + IMPAIRMENT',
      unit: 'currency',
    });
    expect(draft.error).toBeNull();
    const byCompany = new Map(draft.results.map((item) => [item.companyId, item.result]));
    expect(byCompany.get('GRP_MRDN')!.value).toBeCloseTo(1067 * UNIT_MULTIPLIER, 5);
    expect(byCompany.get('GRP_MRDN')!.grade).toBe('A');
    expect(byCompany.get('GRP_CFF')!.value).toBeCloseTo(981 * UNIT_MULTIPLIER, 5);
    expect(byCompany.get('GRP_CFF')!.grade).toBe('B');
    expect(byCompany.get('GRP_KNS')!.status).toBe('BLOCKED');
    expect(byCompany.get('GRP_AURE')!.status).toBe('NOT_APPLICABLE');
    expect(dataset.formulas.some((formula) => formula.id === 'DRAFT')).toBe(false);
  });

  it('supports a draft margin and rejects unknown identifiers or syntax errors', () => {
    const view = compileView(dataset, currentAt);
    const margin = evaluateDraftFormula(dataset, view, {
      expression: 'EBITDA_STD / REVENUE * 100',
      unit: 'percent',
    });
    expect(margin.error).toBeNull();
    const meridian = margin.results.find((item) => item.companyId === 'GRP_MRDN')!;
    expect(meridian.result.value).toBeCloseTo((972 / 2740) * 100, 8);
    expect(meridian.result.unit).toBe('percent');
    expect(meridian.result.dependencies).toContain('EBITDA_STD');

    const unknown = evaluateDraftFormula(dataset, view, {
      expression: 'OPERATING_PROFIT + ADJUSTED_EBITDA',
      unit: 'currency',
    });
    expect(unknown.results).toHaveLength(0);
    expect(unknown.error).toContain('ADJUSTED_EBITDA');

    const invalid = evaluateDraftFormula(dataset, view, {
      expression: 'OPERATING_PROFIT + (',
      unit: 'currency',
    });
    expect(invalid.results).toHaveLength(0);
    expect(invalid.error).toContain('Formula error');
  });

  it('enforces output units and refuses a formula with no reported input', () => {
    const view = compileView(dataset, currentAt);
    const wrongUnit = evaluateDraftFormula(dataset, view, {
      expression: 'REVENUE',
      unit: 'percent',
    });
    expect(wrongUnit.error).toBeNull();
    expect(wrongUnit.results.find((item) => item.companyId === 'GRP_MRDN')!.result).toMatchObject({
      status: 'BLOCKED',
      value: null,
      grade: null,
      reasons: ['UNIT_MISMATCH'],
    });

    const missingCurrency = evaluateDraftFormula(dataset, view, {
      expression: 'EBITDA_STD / REVENUE * 100',
      unit: 'currency',
    });
    expect(
      missingCurrency.results.find((item) => item.companyId === 'GRP_CFF')!.result.reasons,
    ).toContain('UNIT_MISMATCH');

    const constant = evaluateDraftFormula(dataset, view, {
      expression: '1 + 2',
      unit: 'percent',
    });
    expect(constant.results.find((item) => item.companyId === 'GRP_MRDN')!.result).toMatchObject({
      status: 'BLOCKED',
      value: null,
      grade: null,
      reasons: ['NO_REPORTED_INPUT'],
    });
  });
});
