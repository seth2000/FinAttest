import {
  canonicalFilingIds,
  eventIdFromLogicalId,
} from './dataset';
import { collectIdentifiers, FormulaError, parseFormula } from './formula';
import type { FormulaNode } from './formula';
import type {
  CheckResult,
  CompanyView,
  CompiledView,
  Dataset,
  DraftCompanyResult,
  DraftFormulaInput,
  EvidenceGrade,
  EvidenceResult,
  FactResult,
  FactVersion,
  Filing,
  FilingResult,
  FormulaDef,
  FormulaUnit,
  MetricResult,
  MetricStatus,
  Observation,
  ObservationComparison,
  PairComparison,
  PairFlag,
  PairVerdict,
  ReportingEvent,
  Template,
  ValidationRule,
} from './types';

export const UNIT_MULTIPLIER = 1_000_000;

function asTime(value: string): number {
  return Date.parse(value);
}

function dedupe<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function buildEvidence(
  fact: FactVersion,
  activeFilingsById: Map<string, Filing>,
  tolerancePct: number,
): EvidenceResult {
  const activeObservations = fact.observations.filter(
    (observation) => activeFilingsById.has(observation.filingId),
  );
  const primaryIndex = activeObservations.findIndex(
    (observation) => observation.filingId === fact.primaryFilingId,
  );
  const primaryObservation =
    primaryIndex >= 0 ? activeObservations[primaryIndex] : undefined;

  if (!primaryObservation) {
    throw new Error(`Primary observation for ${fact.logicalId} is unavailable at this date.`);
  }

  const ordered = [
    primaryObservation,
    ...activeObservations.filter(
      (observation) => observation.filingId !== primaryObservation.filingId,
    ),
  ];
  const normalized = ordered.map((observation) => observation.amount * UNIT_MULTIPLIER);
  const maxAbs = Math.max(...normalized.map((value) => Math.abs(value)), 0);
  const maxValue = Math.max(...normalized);
  const minValue = Math.min(...normalized);
  const tolerance = Math.max(1e-9, (maxAbs * tolerancePct) / 100);
  const spreadPct = maxAbs === 0 ? 0 : ((maxValue - minValue) / maxAbs) * 100;
  const primaryValue = normalized[0];

  const comparisons: ObservationComparison[] = ordered.map((observation, index) => {
    const normalizedValue = normalized[index];
    const delta =
      index === 0 || primaryValue === 0
        ? 0
        : (Math.abs(normalizedValue - primaryValue) / Math.abs(primaryValue)) * 100;
    return {
      observation,
      filing: activeFilingsById.get(observation.filingId)!,
      normalizedValue,
      deltaFromPrimaryPct: index === 0 ? null : delta,
      agrees: Math.abs(normalizedValue - primaryValue) <= tolerance,
      isPrimary: index === 0,
    };
  });

  const distinctFilings = new Set(ordered.map((observation) => observation.filingId)).size;
  const allAgree = comparisons.every((comparison) => comparison.agrees);
  let status: EvidenceResult['status'];
  let grade: EvidenceGrade;
  let label: string;
  let summary: string;

  if (distinctFilings < 2) {
    status = 'SINGLE_SOURCE';
    grade = 'B';
    label = 'Single source';
    summary = 'One active filing supports this version. No independent second source is available.';
  } else if (!allAgree) {
    status = 'CONFLICT';
    grade = 'C';
    label = 'Sources disagree';
    summary = `${distinctFilings} active filings differ by ${spreadPct.toFixed(2)}%; the tolerance is ${tolerancePct.toFixed(2)}%.`;
  } else {
    status = 'CORROBORATED';
    grade = 'A';
    label = 'Corroborated';
    summary = `${distinctFilings} active filings agree within ${tolerancePct.toFixed(2)}%.`;
  }

  return {
    status,
    grade,
    label,
    summary,
    primaryFilingId: fact.primaryFilingId,
    tolerancePct,
    spreadPct,
    observations: comparisons,
  };
}

function evaluateNumbers(node: FormulaNode, values: Map<string, number>): number {
  if (node.type === 'number') return node.value;
  if (node.type === 'identifier') {
    const value = values.get(node.name);
    if (value === undefined) throw new Error(`Missing numeric input ${node.name}.`);
    return value;
  }
  if (node.type === 'unary') {
    const operand = evaluateNumbers(node.operand, values);
    return node.operator === '+' ? operand : -operand;
  }
  const left = evaluateNumbers(node.left, values);
  const right = evaluateNumbers(node.right, values);
  switch (node.operator) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return left / right;
  }
}

function formatCheckAmount(value: number, currency: string): string {
  return `${(value / UNIT_MULTIPLIER).toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 1,
  })} ${currency} million`;
}

function runChecks(
  data: Dataset,
  event: ReportingEvent,
  factsByItem: Map<string, FactResult>,
): CheckResult[] {
  return data.rules.map((rule) => {
    const identifiers = collectIdentifiers(rule.expression);
    const labels = identifiers.map(
      (identifier) => data.taxonomy.find((item) => item.id === identifier)?.label ?? identifier,
    );
    const ruleFacts = identifiers
      .map((identifier) => factsByItem.get(identifier))
      .filter((fact): fact is FactResult => Boolean(fact));

    if (!rule.applicableTemplates.includes(event.template)) {
      return {
        rule,
        status: 'NOT_APPLICABLE',
        detail: `Not applicable to the ${event.template} template.`,
        difference: null,
        tolerance: null,
        facts: ruleFacts,
      };
    }

    if (ruleFacts.length !== identifiers.length) {
      return {
        rule,
        status: 'NOT_RUN',
        detail: `Not run — ${labels.join(', ')} ${labels.length === 1 ? 'is' : 'are'} not reported in this event.`,
        difference: null,
        tolerance: null,
        facts: ruleFacts,
      };
    }

    const conflicts = ruleFacts.filter((fact) => fact.evidence.status === 'CONFLICT');
    if (conflicts.length > 0) {
      return {
        rule,
        status: 'BLOCKED',
        detail: `Not run — ${conflicts
          .map((fact) => fact.itemName)
          .join(', ')} ${conflicts.length === 1 ? 'has' : 'have'} conflicting sources.`,
        difference: null,
        tolerance: null,
        facts: ruleFacts,
      };
    }

    const values = new Map(ruleFacts.map((fact) => [fact.item, fact.normalizedValue]));
    const difference = Math.abs(evaluateNumbers(parseFormula(rule.expression), values));
    const maxAbs = Math.max(...ruleFacts.map((fact) => Math.abs(fact.normalizedValue)), 0);
    const tolerance = (maxAbs * rule.tolerancePct) / 100;
    const passed = difference <= tolerance + 1e-9;
    return {
      rule,
      status: passed ? 'PASSED' : 'FAILED',
      detail: `${passed ? 'Passed' : 'Failed'} — difference ${formatCheckAmount(
        difference,
        event.presentationCurrency,
      )}; tolerance ${formatCheckAmount(tolerance, event.presentationCurrency)}.`,
      difference,
      tolerance,
      facts: ruleFacts,
    };
  });
}

type FailureKind = 'blocked' | 'missing' | 'not_applicable';

interface FormulaFailure {
  kind: FailureKind;
  code: string;
  message: string;
}

interface EvalOutcome {
  value: number | null;
  currency: string | null;
  leaves: Map<string, FactResult>;
  dependencies: Set<string>;
  failures: FormulaFailure[];
}

interface EvaluationContext {
  data: Dataset;
  event: ReportingEvent;
  factsByItem: Map<string, FactResult>;
  checks: CheckResult[];
}

interface MetricSpec {
  id: string;
  version: string;
  name: string;
  shortName: string;
  description: string;
  expression: string;
  unit: FormulaUnit;
  applicableTemplates: Template[];
  applicableExpenseViews?: ReportingEvent['expenseView'][];
}

function emptyOutcome(): EvalOutcome {
  return {
    value: null,
    currency: null,
    leaves: new Map(),
    dependencies: new Set(),
    failures: [],
  };
}

function mergeOutcomes(left: EvalOutcome, right: EvalOutcome): EvalOutcome {
  const leaves = new Map(left.leaves);
  for (const [key, value] of right.leaves) leaves.set(key, value);
  return {
    value: null,
    currency: null,
    leaves,
    dependencies: new Set([...left.dependencies, ...right.dependencies]),
    failures: [...left.failures, ...right.failures],
  };
}

function combineFailures(...outcomes: EvalOutcome[]): FormulaFailure[] {
  const failures = outcomes.flatMap((outcome) => outcome.failures);
  const seen = new Set<string>();
  return failures.filter((failure) => {
    const key = `${failure.kind}|${failure.code}|${failure.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function failResult(
  ctx: EvaluationContext,
  spec: MetricSpec,
  status: Exclude<MetricStatus, 'OK'>,
  outcome: EvalOutcome,
  failures: FormulaFailure[],
): MetricResult {
  const orderedCodes: FailureKind[] =
    status === 'BLOCKED'
      ? ['blocked', 'missing', 'not_applicable']
      : status === 'NOT_APPLICABLE'
        ? ['not_applicable']
        : ['missing'];
  const relevant = orderedCodes.flatMap((kind) =>
    failures.filter((failure) => failure.kind === kind),
  );
  const messages = dedupe(relevant.map((failure) => failure.message));
  return {
    metricId: spec.id,
    version: spec.version,
    name: spec.name,
    shortName: spec.shortName,
    description: spec.description,
    expression: spec.expression,
    unit: spec.unit,
    status,
    value: null,
    currency: null,
    grade: null,
    evidenceStatus: 'UNAVAILABLE',
    message: messages.join(' ') || 'The metric could not be calculated.',
    reasons: dedupe(relevant.map((failure) => failure.code)),
    leaves: [...outcome.leaves.values()],
    dependencies: [...outcome.dependencies],
  };
}

function weakestGrade(leaves: FactResult[]): EvidenceGrade {
  if (leaves.some((leaf) => leaf.evidence.grade === 'C')) return 'C';
  if (leaves.some((leaf) => leaf.evidence.grade === 'B')) return 'B';
  return 'A';
}

function metricMessage(status: MetricStatus, grade: EvidenceGrade | null): string {
  if (status === 'OK') {
    return grade === 'A'
      ? 'Calculated from corroborated reported inputs.'
      : 'Calculated, but at least one input has a single source.';
  }
  return '';
}

function evaluateMetric(
  ctx: EvaluationContext,
  spec: MetricSpec,
  cache: Map<string, MetricResult>,
  stack: Set<string>,
): MetricResult {
  const cached = cache.get(spec.id);
  if (cached) return cached;

  if (stack.has(spec.id)) {
    return failResult(
      ctx,
      spec,
      'BLOCKED',
      emptyOutcome(),
      [{ kind: 'blocked', code: 'FORMULA_CYCLE', message: 'This formula depends on itself.' }],
    );
  }

  if (!spec.applicableTemplates.includes(ctx.event.template)) {
    const message =
      ctx.event.template === 'BANK'
        ? `${spec.name} is not defined for a bank in this release. A non-answer is the correct answer here.`
        : `${spec.name} is not defined for the ${ctx.event.template.toLowerCase()} template.`;
    const result = failResult(ctx, spec, 'NOT_APPLICABLE', emptyOutcome(), [
      { kind: 'not_applicable', code: 'TEMPLATE_NOT_APPLICABLE', message },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  if (
    spec.applicableExpenseViews &&
    !spec.applicableExpenseViews.includes(ctx.event.expenseView)
  ) {
    const result = failResult(ctx, spec, 'NOT_APPLICABLE', emptyOutcome(), [
      {
        kind: 'not_applicable',
        code: 'EXPENSE_VIEW_NOT_APPLICABLE',
        message: `${spec.name} requires expenses to be presented by function; this event presents them by nature.`,
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  const failedChecks = ctx.checks.filter(
    (check) => check.status === 'FAILED' || check.status === 'BLOCKED',
  );
  if (failedChecks.length > 0) {
    const result = failResult(ctx, spec, 'BLOCKED', emptyOutcome(), [
      {
        kind: 'blocked',
        code: 'VALIDATION_FAILED',
        message: `Blocked by ${failedChecks[0].rule.name.toLowerCase()}: ${failedChecks[0].detail}`,
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  let ast: FormulaNode;
  try {
    ast = parseFormula(spec.expression);
  } catch (error) {
    const result = failResult(ctx, spec, 'BLOCKED', emptyOutcome(), [
      {
        kind: 'blocked',
        code: 'FORMULA_ERROR',
        message: (error as Error).message,
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  stack.add(spec.id);
  const data = ctx.data;
  const taxonomyIds = new Set(data.taxonomy.map((item) => item.id));
  const formulasById = new Map(data.formulas.map((formula) => [formula.id, formula]));

  const evalNode = (node: FormulaNode): EvalOutcome => {
    if (node.type === 'number') {
      return { ...emptyOutcome(), value: node.value };
    }

    if (node.type === 'identifier') {
      const fact = ctx.factsByItem.get(node.name);
      if (taxonomyIds.has(node.name)) {
        if (!fact) {
          const label = data.taxonomy.find((item) => item.id === node.name)?.label ?? node.name;
          return {
            ...emptyOutcome(),
            failures: [
              {
                kind: 'missing',
                code: 'MISSING_INPUT',
                message: `Missing reported input: ${label}.`,
              },
            ],
          };
        }
        const leaves = new Map([[fact.logicalId, fact]]);
        if (fact.evidence.status === 'CONFLICT') {
          return {
            value: null,
            currency: fact.currency,
            leaves,
            dependencies: new Set(),
            failures: [
              {
                kind: 'blocked',
                code: 'INPUT_CONFLICT',
                message: `${fact.itemName} has conflicting source values. Resolve the conflict before using this metric.`,
              },
            ],
          };
        }
        return {
          value: fact.normalizedValue,
          currency: fact.currency,
          leaves,
          dependencies: new Set(),
          failures: [],
        };
      }

      const formula = formulasById.get(node.name);
      if (formula) {
        const nested = evaluateMetric(ctx, formula, cache, stack);
        const leaves = new Map(nested.leaves.map((leaf) => [leaf.logicalId, leaf]));
        const dependencies = new Set([...nested.dependencies, formula.id]);
        if (nested.status === 'OK' && nested.value !== null) {
          return {
            value: nested.value,
            currency: nested.unit === 'currency' ? nested.currency : null,
            leaves,
            dependencies,
            failures: [],
          };
        }
        return {
          value: null,
          currency: null,
          leaves,
          dependencies,
          failures: [
            {
              kind:
                nested.status === 'NOT_APPLICABLE'
                  ? 'not_applicable'
                  : nested.status === 'BLOCKED'
                    ? 'blocked'
                    : 'missing',
              code: nested.reasons[0] ?? 'INPUT_UNAVAILABLE',
              message: nested.message,
            },
          ],
        };
      }

      return {
        ...emptyOutcome(),
        failures: [
          {
            kind: 'blocked',
            code: 'UNKNOWN_IDENTIFIER',
            message: `Unknown identifier "${node.name}".`,
          },
        ],
      };
    }

    if (node.type === 'unary') {
      const operand = evalNode(node.operand);
      return {
        ...operand,
        value:
          operand.value === null
            ? null
            : node.operator === '+'
              ? operand.value
              : -operand.value,
      };
    }

    const left = evalNode(node.left);
    const right = evalNode(node.right);
    const combined = mergeOutcomes(left, right);
    combined.failures = combineFailures(left, right);
    combined.value = null;
    combined.currency = null;

    const addFailure = (failure: FormulaFailure) => {
      if (
        !combined.failures.some(
          (existing) =>
            existing.kind === failure.kind &&
            existing.code === failure.code &&
            existing.message === failure.message,
        )
      ) {
        combined.failures.push(failure);
      }
    };

    if (left.value === null || right.value === null) {
      return combined;
    }

    const lv = left.value;
    const rv = right.value;
    const lc = left.currency;
    const rc = right.currency;

    switch (node.operator) {
      case '+':
      case '-': {
        if (lc && rc && lc !== rc) {
          addFailure({
            kind: 'blocked',
            code: 'CURRENCY_MISMATCH',
            message: `Cannot combine ${lc} and ${rc} without an exchange rate.`,
          });
          return combined;
        }
        combined.value = node.operator === '+' ? lv + rv : lv - rv;
        combined.currency = lc ?? rc;
        return combined;
      }
      case '*': {
        if (lc && rc) {
          addFailure({
            kind: 'blocked',
            code: 'INCOMPATIBLE_UNITS',
            message: 'Cannot multiply two currency amounts.',
          });
          return combined;
        }
        combined.value = lv * rv;
        combined.currency = lc ?? rc;
        return combined;
      }
      case '/': {
        if (rv === 0) {
          addFailure({
            kind: 'blocked',
            code: 'ZERO_DENOMINATOR',
            message: 'The formula divides by zero.',
          });
          return combined;
        }
        if (lc && rc) {
          if (lc !== rc) {
            addFailure({
              kind: 'blocked',
              code: 'CURRENCY_MISMATCH',
              message: `Cannot divide ${lc} by ${rc} without an exchange rate.`,
            });
            return combined;
          }
          combined.value = lv / rv;
          combined.currency = null;
          return combined;
        }
        if (!lc && rc) {
          addFailure({
            kind: 'blocked',
            code: 'INCOMPATIBLE_UNITS',
            message: 'Cannot divide a scalar by a currency amount.',
          });
          return combined;
        }
        combined.value = lv / rv;
        combined.currency = lc;
        return combined;
      }
    }
  };

  let outcome: EvalOutcome;
  try {
    outcome = evalNode(ast);
  } finally {
    stack.delete(spec.id);
  }

  const failures = combineFailures(outcome);
  const blocked = failures.filter((failure) => failure.kind === 'blocked');
  if (blocked.length > 0) {
    const result = failResult(ctx, spec, 'BLOCKED', outcome, blocked);
    cache.set(spec.id, result);
    return result;
  }
  const notApplicable = failures.filter((failure) => failure.kind === 'not_applicable');
  if (notApplicable.length > 0) {
    const result = failResult(ctx, spec, 'NOT_APPLICABLE', outcome, notApplicable);
    cache.set(spec.id, result);
    return result;
  }
  const missing = failures.filter((failure) => failure.kind === 'missing');
  if (missing.length > 0 || outcome.value === null || !Number.isFinite(outcome.value)) {
    const result = failResult(
      ctx,
      spec,
      'MISSING',
      outcome,
      missing.length > 0
        ? missing
        : [{ kind: 'missing', code: 'NO_VALUE', message: 'No value could be calculated.' }],
    );
    cache.set(spec.id, result);
    return result;
  }

  if (spec.unit === 'currency' && outcome.currency === null) {
    const result = failResult(ctx, spec, 'BLOCKED', outcome, [
      {
        kind: 'blocked',
        code: 'UNIT_MISMATCH',
        message: 'Currency output requires an expression that resolves to a currency amount.',
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  if (spec.unit === 'percent' && outcome.currency !== null) {
    const result = failResult(ctx, spec, 'BLOCKED', outcome, [
      {
        kind: 'blocked',
        code: 'UNIT_MISMATCH',
        message: 'Percent output requires a dimensionless expression, not a currency amount.',
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  const leaves = [...outcome.leaves.values()];
  if (leaves.length === 0) {
    const result = failResult(ctx, spec, 'BLOCKED', outcome, [
      {
        kind: 'blocked',
        code: 'NO_REPORTED_INPUT',
        message: 'The formula does not reference any reported fact.',
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  const grade = weakestGrade(leaves);
  const result: MetricResult = {
    metricId: spec.id,
    version: spec.version,
    name: spec.name,
    shortName: spec.shortName,
    description: spec.description,
    expression: spec.expression,
    unit: spec.unit,
    status: 'OK',
    value: outcome.value,
    currency: spec.unit === 'currency' ? outcome.currency : null,
    grade,
    evidenceStatus: grade === 'A' ? 'CORROBORATED' : 'SINGLE_SOURCE',
    message: metricMessage('OK', grade),
    reasons: [],
    leaves,
    dependencies: [...outcome.dependencies],
  };
  cache.set(spec.id, result);
  return result;
}

function contextForCompany(data: Dataset, companyView: CompanyView): EvaluationContext {
  return {
    data,
    event: companyView.event,
    factsByItem: new Map(companyView.facts.map((fact) => [fact.item, fact])),
    checks: companyView.checks,
  };
}

function resolveFilingResults(
  data: Dataset,
  eventId: string,
  asOfTime: number,
  canonical: Map<string, string>,
): FilingResult[] {
  return data.filings
    .filter((filing) => filing.eventId === eventId && asTime(filing.publishedAt) <= asOfTime)
    .sort(
      (a, b) =>
        asTime(a.publishedAt) - asTime(b.publishedAt) || a.id.localeCompare(b.id),
    )
    .map((filing) => {
      const canonicalId = canonical.get(filing.id) ?? filing.id;
      return {
        ...filing,
        corpus: canonicalId === filing.id ? 'ACTIVE' : 'DUPLICATE',
        duplicateOf: canonicalId === filing.id ? null : canonicalId,
      };
    });
}

export function compileView(data: Dataset, asOf: string): CompiledView {
  const asOfTime = asTime(asOf);
  const tolerancePct = data.manifest.evidenceTolerancePct;
  const canonical = canonicalFilingIds(data);
  const taxonomyById = new Map(data.taxonomy.map((item) => [item.id, item]));
  const toleranceDate = asOfTime;
  const companyViews: CompanyView[] = [];

  for (const company of data.companies) {
    const event = data.events.find((candidate) => candidate.companyId === company.id);
    if (!event) throw new Error(`No reporting event for company ${company.id}.`);
    const filings = resolveFilingResults(data, event.id, toleranceDate, canonical);
    const activeFilingsById = new Map(
      filings
        .filter((filing) => filing.corpus === 'ACTIVE')
        .map((filing) => [filing.id, filing]),
    );

    const factsForEvent = data.facts.filter(
      (fact) =>
        eventIdFromLogicalId(fact.logicalId) === event.id &&
        asTime(fact.knownFrom) <= toleranceDate &&
        activeFilingsById.has(fact.primaryFilingId),
    );
    const factsByLogicalId = new Map<string, FactVersion[]>();
    for (const fact of factsForEvent) {
      const versions = factsByLogicalId.get(fact.logicalId) ?? [];
      versions.push(fact);
      factsByLogicalId.set(fact.logicalId, versions);
    }

    const facts: FactResult[] = [];
    for (const [logicalId, versions] of factsByLogicalId) {
      versions.sort((a, b) => a.version - b.version);
      const selected = versions[versions.length - 1];
      const taxonomyItem = taxonomyById.get(selected.item);
      if (!taxonomyItem) throw new Error(`Unknown item ${selected.item}.`);
      const evidence = buildEvidence(selected, activeFilingsById, tolerancePct);
      const primary = evidence.observations[0];
      facts.push({
        logicalId: selected.logicalId,
        item: selected.item,
        itemName: taxonomyItem.label,
        definition: taxonomyItem.definition,
        version: selected.version,
        knownFrom: selected.knownFrom,
        amount: primary.observation.amount,
        normalizedValue: primary.normalizedValue,
        currency: primary.observation.currency,
        unitLabel: `${primary.observation.currency} million`,
        changeNote: selected.changeNote ?? null,
        evidence,
        primary,
        corroborations: evidence.observations.filter((comparison) => !comparison.isPrimary),
        history: versions,
      });
    }
    facts.sort(
      (a, b) =>
        (taxonomyById.get(a.item)?.order ?? 0) - (taxonomyById.get(b.item)?.order ?? 0),
    );

    const factsByItem = new Map(facts.map((fact) => [fact.item, fact]));
    const checks = runChecks(data, event, factsByItem);
    const baseView: CompanyView = {
      company,
      event,
      listings: company.listings,
      filings,
      facts,
      derived: {},
      checks,
    };
    const context = contextForCompany(data, baseView);
    const cache = new Map<string, MetricResult>();
    for (const formula of [...data.formulas].sort((a, b) => a.order - b.order)) {
      evaluateMetric(context, formula, cache, new Set());
    }
    baseView.derived = Object.fromEntries(cache.entries());
    companyViews.push(baseView);
  }

  const allKnownFilings = companyViews.flatMap((view) => view.filings);
  const activeKnown = allKnownFilings.filter((filing) => filing.corpus === 'ACTIVE');
  const allFacts = companyViews.flatMap((view) => view.facts);
  const usableByMetric: Record<string, number> = {};
  for (const formula of data.formulas) {
    usableByMetric[formula.id] = companyViews.filter(
      (view) => view.derived[formula.id]?.status === 'OK',
    ).length;
  }

  return {
    asOf,
    preset: data.manifest.presets.find((preset) => preset.at === asOf) ?? null,
    tolerancePct,
    stats: {
      companies: data.companies.length,
      listings: data.companies.reduce((total, company) => total + company.listings.length, 0),
      totalFilings: data.filings.length,
      knownFilings: allKnownFilings.length,
      activeFilings: activeKnown.length,
      duplicatesSkipped: allKnownFilings.length - activeKnown.length,
      reportingEvents: data.events.length,
      factsKnown: allFacts.length,
      corroboratedFacts: allFacts.filter((fact) => fact.evidence.status === 'CORROBORATED')
        .length,
      singleSourceFacts: allFacts.filter((fact) => fact.evidence.status === 'SINGLE_SOURCE').length,
      conflictedFacts: allFacts.filter((fact) => fact.evidence.status === 'CONFLICT').length,
      usableByMetric,
    },
    companies: companyViews,
  };
}

export function evaluateDraftFormula(
  data: Dataset,
  view: CompiledView,
  draft: DraftFormulaInput,
): { results: DraftCompanyResult[]; error: string | null } {
  const expression = draft.expression.trim();
  if (!expression) return { results: [], error: 'Enter a formula to evaluate.' };

  try {
    parseFormula(expression);
    const allowed = new Set([...data.taxonomy.map((item) => item.id), ...data.formulas.map((item) => item.id)]);
    for (const identifier of collectIdentifiers(expression)) {
      if (!allowed.has(identifier)) {
        return {
          results: [],
          error: `Unknown identifier "${identifier}". Use an item from the data dictionary or a saved metric.`,
        };
      }
    }
  } catch (error) {
    return {
      results: [],
      error:
        error instanceof FormulaError ? error.message : (error as Error).message,
    };
  }

  const spec: MetricSpec = {
    id: 'DRAFT',
    version: 'draft',
    name: draft.name?.trim() || 'Draft formula',
    shortName: 'Draft',
    description: 'A local formula draft. It uses the same evidence gates as the saved formula library.',
    expression,
    unit: draft.unit,
    applicableTemplates: ['CORPORATE', 'MINING'],
  };

  const results = view.companies.map((companyView) => {
    const context = contextForCompany(data, companyView);
    const cache = new Map<string, MetricResult>(Object.entries(companyView.derived));
    return {
      companyId: companyView.company.id,
      result: evaluateMetric(context, spec, cache, new Set()),
    };
  });
  return { results, error: null };
}

function unavailableLabel(result: MetricResult): string {
  if (result.status === 'NOT_APPLICABLE') return `not applicable — ${result.message}`;
  if (result.status === 'BLOCKED') return `review required — ${result.message}`;
  return `not available — ${result.message}`;
}

function templateFamily(template: Template): 'FINANCIAL' | 'NON_FINANCIAL' {
  return template === 'BANK' ? 'FINANCIAL' : 'NON_FINANCIAL';
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date));
}

export function comparePair(
  data: Dataset,
  view: CompiledView,
  leftCompanyId: string,
  rightCompanyId: string,
  metricId: string,
): PairComparison {
  const leftView = view.companies.find((candidate) => candidate.company.id === leftCompanyId);
  const rightView = view.companies.find((candidate) => candidate.company.id === rightCompanyId);
  if (!leftView || !rightView) throw new Error('Both companies must exist in the snapshot.');
  const left = leftView.derived[metricId];
  const right = rightView.derived[metricId];
  if (!left || !right) throw new Error(`Unknown metric ${metricId}.`);

  const flags: PairFlag[] = [];
  const bothUsable = left.status === 'OK' && right.status === 'OK';

  if (!bothUsable) {
    const leftDetail =
      left.status === 'OK' ? 'available' : unavailableLabel(left);
    const rightDetail =
      right.status === 'OK' ? 'available' : unavailableLabel(right);
    flags.push({
      code: 'VALUE_UNAVAILABLE',
      label: 'At least one value is unavailable',
      detail: `${leftView.company.shortName}: ${leftDetail}. ${rightView.company.shortName}: ${rightDetail}.`,
      severity: 'BLOCKER',
    });
  }

  if (
    templateFamily(leftView.event.template) !== templateFamily(rightView.event.template)
  ) {
    flags.push({
      code: 'TEMPLATE_MISMATCH',
      label: 'Industry templates do not line up',
      detail: `${leftView.company.shortName} uses ${leftView.event.template}; ${rightView.company.shortName} uses ${rightView.event.template}. Corporate EBITDA is not a meaningful measure for a bank.`,
      severity: 'BLOCKER',
    });
  }

  if (
    bothUsable &&
    left.unit === 'currency' &&
    left.currency !== right.currency
  ) {
    flags.push({
      code: 'CURRENCY_NOT_CONVERTED',
      label: 'Different currencies, no FX conversion',
      detail: `${leftView.company.shortName} reports in ${left.currency}; ${rightView.company.shortName} reports in ${right.currency}. This prototype does not apply an exchange rate.`,
      severity: 'BLOCKER',
    });
  }

  if (bothUsable) {
    const a = leftView.event;
    const b = rightView.event;
    const an = leftView.company.shortName;
    const bn = rightView.company.shortName;

    if (a.accountingBasis !== b.accountingBasis) {
      flags.push({
        code: 'ACCOUNTING_BASIS_DIFFERS',
        label: 'Accounting bases differ',
        detail: `${an} reports under ${a.accountingBasis}; ${bn} reports under ${b.accountingBasis}. Operating profit and lease accounting can follow different rules; no basis adjustment is applied.`,
        severity: 'CAUTION',
      });
    } else if (a.presentationStandard !== b.presentationStandard) {
      flags.push({
        code: 'PRESENTATION_STANDARD_DIFFERS',
        label: 'Presentation standards differ',
        detail: `${an} uses ${a.presentationStandard}; ${bn} uses ${b.presentationStandard}. The operating-profit subtotal may sit at a different point in the income statement.`,
        severity: 'CAUTION',
      });
    }

    if (a.leaseModel !== b.leaseModel) {
      flags.push({
        code: 'LEASE_MODEL_DIFFERS',
        label: 'Lease accounting differs',
        detail: `${an} uses ${a.leaseModel}; ${bn} uses ${b.leaseModel}. Lease accounting can change operating profit and EBITDA. No adjustment is applied.`,
        severity: 'CAUTION',
      });
    }

    if (a.expenseView !== b.expenseView) {
      flags.push({
        code: 'EXPENSE_VIEW_DIFFERS',
        label: 'Expense presentation differs',
        detail: `${an} presents expenses ${a.expenseView === 'BY_NATURE' ? 'by nature' : 'by function'}; ${bn} presents them ${b.expenseView === 'BY_NATURE' ? 'by nature' : 'by function'}. D&A can appear in different lines or only in the notes.`,
        severity: 'CAUTION',
      });
    }

    if (a.period.end !== b.period.end) {
      flags.push({
        code: 'PERIOD_MISALIGNED',
        label: 'Fiscal periods are not aligned',
        detail: `${an} ${a.period.label} ends ${formatDate(a.period.end)}; ${bn} ${b.period.label} ends ${formatDate(b.period.end)}. No calendarisation or TTM alignment is applied.`,
        severity: 'CAUTION',
      });
    }

    if (a.revenueBasis !== b.revenueBasis) {
      flags.push({
        code: 'REVENUE_BASIS_DIFFERS',
        label: 'Revenue is presented on different bases',
        detail: `${an} reports revenue ${a.revenueBasis === 'NET_AGENT' ? 'net (agent)' : 'gross (principal)'}; ${bn} reports it ${b.revenueBasis === 'NET_AGENT' ? 'net (agent)' : 'gross (principal)'}. Revenue levels and any margin comparison are affected.`,
        severity: 'CAUTION',
      });
    }

    if (left.grade === 'B' || right.grade === 'B') {
      flags.push({
        code: 'SINGLE_SOURCE_EVIDENCE',
        label: 'A usable value depends on one source',
        detail: `Evidence grades are ${an} ${left.grade ?? '—'} and ${bn} ${right.grade ?? '—'}. At least one input is supported by a single filing rather than independent corroboration.`,
        severity: 'CAUTION',
      });
    }
  }

  const hasBlocker = flags.some((flag) => flag.severity === 'BLOCKER');
  const verdict: PairVerdict = hasBlocker ? 'BLOCKED' : flags.length > 0 ? 'CAUTION' : 'ALIGNED';

  let summary: string;
  if (verdict === 'ALIGNED') {
    summary = 'No tracked basis, period, presentation or evidence differences. This is not a guarantee of comparability.';
  } else if (verdict === 'BLOCKED') {
    summary = bothUsable
      ? 'Both values exist, but the units or issuer types cannot be compared on this metric without a different question or an explicit conversion.'
      : 'One or more values cannot support a comparison yet. Resolve the blocker instead of ranking the numbers.';
  } else {
    summary = `${flags.length} tracked ${flags.length === 1 ? 'difference sits' : 'differences sit'} between these numbers. Read the flags before comparing them.`;
  }

  return {
    leftCompanyId,
    rightCompanyId,
    metricId,
    verdict,
    summary,
    flags,
    left,
    right,
  };
}
