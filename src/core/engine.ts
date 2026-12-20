import {
  canonicalFilingIds,
  eventIdFromLogicalId,
} from './dataset';
import { collectIdentifiers, FormulaError, parseFormula } from './formula';
import type { FormulaNode } from './formula';
import { humanizeEnum } from './format';
import {
  localizeEvent,
  localizeFormula,
  localizeRule,
  localizeTaxonomyItem,
} from '../i18n/data';
import { localizeFormulaError, translate, type MessageKey } from '../i18n/messages';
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
  Locale,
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
  locale: Locale,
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
    label = translate(locale, 'engine.evidence.singleLabel');
    summary = translate(locale, 'engine.evidence.singleSummary');
  } else if (!allAgree) {
    status = 'CONFLICT';
    grade = 'C';
    label = translate(locale, 'engine.evidence.conflictLabel');
    summary = translate(locale, 'engine.evidence.conflictSummary', {
      count: distinctFilings,
      spread: spreadPct.toFixed(2),
      tolerance: tolerancePct.toFixed(2),
    });
  } else {
    status = 'CORROBORATED';
    grade = 'A';
    label = translate(locale, 'engine.evidence.corroboratedLabel');
    summary = translate(locale, 'engine.evidence.corroboratedSummary', {
      count: distinctFilings,
      tolerance: tolerancePct.toFixed(2),
    });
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

function formatCheckAmount(value: number, currency: string, locale: Locale): string {
  const amount = (value / UNIT_MULTIPLIER).toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 1,
  });
  return translate(locale, 'engine.check.amount', { value: amount, currency });
}

function runChecks(
  data: Dataset,
  event: ReportingEvent,
  factsByItem: Map<string, FactResult>,
  locale: Locale,
): CheckResult[] {
  return data.rules.map((rule) => {
    const localizedRule = localizeRule(rule, locale);
    const separator = locale === 'zh-CN' ? '、' : ', ';
    const identifiers = collectIdentifiers(rule.expression);
    const labels = identifiers.map(
      (identifier) => {
        const item = data.taxonomy.find((candidate) => candidate.id === identifier);
        return item ? localizeTaxonomyItem(item, locale).label : identifier;
      },
    );
    const ruleFacts = identifiers
      .map((identifier) => factsByItem.get(identifier))
      .filter((fact): fact is FactResult => Boolean(fact));

    if (!rule.applicableTemplates.includes(event.template)) {
      return {
        rule: localizedRule,
        status: 'NOT_APPLICABLE',
        detail: translate(locale, 'engine.check.notApplicable', {
          template: humanizeEnum(event.template, locale),
        }),
        difference: null,
        tolerance: null,
        facts: ruleFacts,
      };
    }

    if (ruleFacts.length !== identifiers.length) {
      return {
        rule: localizedRule,
        status: 'NOT_RUN',
        detail: translate(
          locale,
          labels.length === 1
            ? 'engine.check.notRunMissingOne'
            : 'engine.check.notRunMissingMany',
          { items: labels.join(separator) },
        ),
        difference: null,
        tolerance: null,
        facts: ruleFacts,
      };
    }

    const conflicts = ruleFacts.filter((fact) => fact.evidence.status === 'CONFLICT');
    if (conflicts.length > 0) {
      return {
        rule: localizedRule,
        status: 'BLOCKED',
        detail: translate(
          locale,
          conflicts.length === 1
            ? 'engine.check.notRunConflictOne'
            : 'engine.check.notRunConflictMany',
          { items: conflicts.map((fact) => fact.itemName).join(separator) },
        ),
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
      rule: localizedRule,
      status: passed ? 'PASSED' : 'FAILED',
      detail: translate(
        locale,
        passed ? 'engine.check.passed' : 'engine.check.failed',
        {
          difference: formatCheckAmount(difference, event.presentationCurrency, locale),
          tolerance: formatCheckAmount(tolerance, event.presentationCurrency, locale),
        },
      ),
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
  locale: Locale;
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
    message: messages.join(' ') || translate(ctx.locale, 'engine.metric.cannot'),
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

function metricMessage(
  status: MetricStatus,
  grade: EvidenceGrade | null,
  locale: Locale,
): string {
  if (status === 'OK') {
    return grade === 'A'
      ? translate(locale, 'engine.metric.okCorroborated')
      : translate(locale, 'engine.metric.okSingle');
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
      [
        {
          kind: 'blocked',
          code: 'FORMULA_CYCLE',
          message: translate(ctx.locale, 'engine.metric.cycle'),
        },
      ],
    );
  }

  if (!spec.applicableTemplates.includes(ctx.event.template)) {
    const message =
      ctx.event.template === 'BANK'
        ? translate(ctx.locale, 'engine.metric.bankNotApplicable', { name: spec.name })
        : translate(ctx.locale, 'engine.metric.templateNotApplicable', {
            name: spec.name,
            template: humanizeEnum(ctx.event.template, ctx.locale),
          });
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
        message: translate(ctx.locale, 'engine.metric.expenseNotApplicable', {
          name: spec.name,
        }),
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
        message: translate(ctx.locale, 'engine.metric.validationFailed', {
          rule: failedChecks[0].rule.name,
          detail: failedChecks[0].detail,
        }),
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
        message: localizeFormulaError((error as Error).message, ctx.locale),
      },
    ]);
    cache.set(spec.id, result);
    return result;
  }

  stack.add(spec.id);
  const data = ctx.data;
  const taxonomyIds = new Set(data.taxonomy.map((item) => item.id));
  const formulasById = new Map(
    data.formulas.map((formula) => [formula.id, localizeFormula(formula, ctx.locale)]),
  );

  const evalNode = (node: FormulaNode): EvalOutcome => {
    if (node.type === 'number') {
      return { ...emptyOutcome(), value: node.value };
    }

    if (node.type === 'identifier') {
      const fact = ctx.factsByItem.get(node.name);
      if (taxonomyIds.has(node.name)) {
        if (!fact) {
          const taxonomyItem = data.taxonomy.find((item) => item.id === node.name);
          const label = taxonomyItem
            ? localizeTaxonomyItem(taxonomyItem, ctx.locale).label
            : node.name;
          return {
            ...emptyOutcome(),
            failures: [
              {
                kind: 'missing',
                code: 'MISSING_INPUT',
                message: translate(ctx.locale, 'engine.metric.missingInput', { item: label }),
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
                message: translate(ctx.locale, 'engine.metric.conflict', {
                  item: fact.itemName,
                }),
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
            message: translate(ctx.locale, 'engine.metric.unknownIdentifier', {
              identifier: node.name,
            }),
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
            message: translate(ctx.locale, 'engine.metric.currencyCombine', {
              left: lc,
              right: rc,
            }),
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
            message: translate(ctx.locale, 'engine.metric.multiplyCurrency'),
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
            message: translate(ctx.locale, 'engine.metric.divideZero'),
          });
          return combined;
        }
        if (lc && rc) {
          if (lc !== rc) {
            addFailure({
              kind: 'blocked',
              code: 'CURRENCY_MISMATCH',
              message: translate(ctx.locale, 'engine.metric.currencyDivide', {
                left: lc,
                right: rc,
              }),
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
            message: translate(ctx.locale, 'engine.metric.divideScalarByCurrency'),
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
        : [
            {
              kind: 'missing',
              code: 'NO_VALUE',
              message: translate(ctx.locale, 'engine.metric.noValue'),
            },
          ],
    );
    cache.set(spec.id, result);
    return result;
  }

  if (spec.unit === 'currency' && outcome.currency === null) {
    const result = failResult(ctx, spec, 'BLOCKED', outcome, [
      {
        kind: 'blocked',
        code: 'UNIT_MISMATCH',
        message: translate(ctx.locale, 'engine.metric.currencyOutputNeedsAmount'),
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
        message: translate(ctx.locale, 'engine.metric.percentOutputNeedsDimensionless'),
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
        message: translate(ctx.locale, 'engine.metric.noReportedInput'),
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
    message: metricMessage('OK', grade, ctx.locale),
    reasons: [],
    leaves,
    dependencies: [...outcome.dependencies],
  };
  cache.set(spec.id, result);
  return result;
}

function contextForCompany(
  data: Dataset,
  companyView: CompanyView,
  locale: Locale,
): EvaluationContext {
  return {
    data,
    event: companyView.event,
    factsByItem: new Map(companyView.facts.map((fact) => [fact.item, fact])),
    checks: companyView.checks,
    locale,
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

export function compileView(data: Dataset, asOf: string, locale: Locale = 'en'): CompiledView {
  const asOfTime = asTime(asOf);
  const tolerancePct = data.manifest.evidenceTolerancePct;
  const canonical = canonicalFilingIds(data);
  const taxonomyById = new Map(
    data.taxonomy.map((item) => [item.id, localizeTaxonomyItem(item, locale)]),
  );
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
      const evidence = buildEvidence(selected, activeFilingsById, tolerancePct, locale);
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
        unitLabel: translate(locale, 'paper.million', { currency: primary.observation.currency }),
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
    const checks = runChecks(data, event, factsByItem, locale);
    const baseView: CompanyView = {
      company,
      event,
      listings: company.listings,
      filings,
      facts,
      derived: {},
      checks,
    };
    const context = contextForCompany(data, baseView, locale);
    const cache = new Map<string, MetricResult>();
    for (const formula of [...data.formulas].sort((a, b) => a.order - b.order)) {
      evaluateMetric(context, localizeFormula(formula, locale), cache, new Set());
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
    locale,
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
  const locale = view.locale ?? 'en';
  const expression = draft.expression.trim();
  if (!expression) {
    return { results: [], error: translate(locale, 'engine.draft.empty') };
  }

  try {
    parseFormula(expression);
    const allowed = new Set([...data.taxonomy.map((item) => item.id), ...data.formulas.map((item) => item.id)]);
    for (const identifier of collectIdentifiers(expression)) {
      if (!allowed.has(identifier)) {
        return {
          results: [],
          error: translate(locale, 'engine.draft.unknown', { identifier }),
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
    name: draft.name?.trim() || translate(locale, 'engine.draft.name'),
    shortName: translate(locale, 'lab.draft'),
    description: translate(locale, 'engine.draft.description'),
    expression,
    unit: draft.unit,
    applicableTemplates: ['CORPORATE', 'MINING'],
  };

  const results = view.companies.map((companyView) => {
    const context = contextForCompany(data, companyView, locale);
    const cache = new Map<string, MetricResult>(Object.entries(companyView.derived));
    return {
      companyId: companyView.company.id,
      result: evaluateMetric(context, spec, cache, new Set()),
    };
  });
  return { results, error: null };
}

function unavailableLabel(result: MetricResult, locale: Locale): string {
  const key =
    result.status === 'NOT_APPLICABLE'
      ? 'engine.unavailable.notApplicable'
      : result.status === 'BLOCKED'
        ? 'engine.unavailable.blocked'
        : 'engine.unavailable.missing';
  return translate(locale, key, { message: result.message });
}

function templateFamily(template: Template): 'FINANCIAL' | 'NON_FINANCIAL' {
  return template === 'BANK' ? 'FINANCIAL' : 'NON_FINANCIAL';
}

function formatDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-GB', {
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
  const locale = view.locale ?? 'en';
  const leftView = view.companies.find((candidate) => candidate.company.id === leftCompanyId);
  const rightView = view.companies.find((candidate) => candidate.company.id === rightCompanyId);
  if (!leftView || !rightView) throw new Error('Both companies must exist in the snapshot.');
  const left = leftView.derived[metricId];
  const right = rightView.derived[metricId];
  if (!left || !right) throw new Error(`Unknown metric ${metricId}.`);

  const flags: PairFlag[] = [];
  const bothUsable = left.status === 'OK' && right.status === 'OK';
  const addFlag = (
    code: string,
    severity: PairFlag['severity'],
    variables: Record<string, string | number>,
  ) => {
    flags.push({
      code,
      label: translate(locale, `flag.${code}.label` as MessageKey),
      detail: translate(locale, `flag.${code}.detail` as MessageKey, variables),
      severity,
    });
  };
  const expenseWord = (view: ReportingEvent['expenseView']) =>
    locale === 'zh-CN'
      ? humanizeEnum(view, locale)
      : view === 'BY_NATURE'
        ? 'by nature'
        : 'by function';
  const revenueWord = (basis: ReportingEvent['revenueBasis']) =>
    locale === 'zh-CN'
      ? humanizeEnum(basis, locale)
      : basis === 'NET_AGENT'
        ? 'net (agent)'
        : 'gross (principal)';

  if (!bothUsable) {
    const available = translate(locale, 'engine.unavailable.available');
    addFlag('VALUE_UNAVAILABLE', 'BLOCKER', {
      left: leftView.company.shortName,
      right: rightView.company.shortName,
      leftDetail: left.status === 'OK' ? available : unavailableLabel(left, locale),
      rightDetail: right.status === 'OK' ? available : unavailableLabel(right, locale),
    });
  }

  if (
    templateFamily(leftView.event.template) !== templateFamily(rightView.event.template)
  ) {
    addFlag('TEMPLATE_MISMATCH', 'BLOCKER', {
      left: leftView.company.shortName,
      right: rightView.company.shortName,
      leftTemplate: humanizeEnum(leftView.event.template, locale),
      rightTemplate: humanizeEnum(rightView.event.template, locale),
    });
  }

  if (
    bothUsable &&
    left.unit === 'currency' &&
    left.currency !== right.currency
  ) {
    addFlag('CURRENCY_NOT_CONVERTED', 'BLOCKER', {
      left: leftView.company.shortName,
      right: rightView.company.shortName,
      leftCurrency: left.currency ?? '—',
      rightCurrency: right.currency ?? '—',
    });
  }

  if (bothUsable) {
    const a = leftView.event;
    const b = rightView.event;
    const an = leftView.company.shortName;
    const bn = rightView.company.shortName;

    if (a.accountingBasis !== b.accountingBasis) {
      addFlag('ACCOUNTING_BASIS_DIFFERS', 'CAUTION', {
        left: an,
        right: bn,
        leftBasis: humanizeEnum(a.accountingBasis, locale),
        rightBasis: humanizeEnum(b.accountingBasis, locale),
      });
    } else if (a.presentationStandard !== b.presentationStandard) {
      addFlag('PRESENTATION_STANDARD_DIFFERS', 'CAUTION', {
        left: an,
        right: bn,
        leftStandard: humanizeEnum(a.presentationStandard, locale),
        rightStandard: humanizeEnum(b.presentationStandard, locale),
      });
    }

    if (a.leaseModel !== b.leaseModel) {
      addFlag('LEASE_MODEL_DIFFERS', 'CAUTION', {
        left: an,
        right: bn,
        leftModel: humanizeEnum(a.leaseModel, locale),
        rightModel: humanizeEnum(b.leaseModel, locale),
      });
    }

    if (a.expenseView !== b.expenseView) {
      addFlag('EXPENSE_VIEW_DIFFERS', 'CAUTION', {
        left: an,
        right: bn,
        leftView: expenseWord(a.expenseView),
        rightView: expenseWord(b.expenseView),
      });
    }

    if (a.period.end !== b.period.end) {
      addFlag('PERIOD_MISALIGNED', 'CAUTION', {
        left: an,
        right: bn,
        leftPeriod: localizeEvent(a, locale).period.label,
        rightPeriod: localizeEvent(b, locale).period.label,
        leftDate: formatDate(a.period.end, locale),
        rightDate: formatDate(b.period.end, locale),
      });
    }

    if (a.revenueBasis !== b.revenueBasis) {
      addFlag('REVENUE_BASIS_DIFFERS', 'CAUTION', {
        left: an,
        right: bn,
        leftBasis: revenueWord(a.revenueBasis),
        rightBasis: revenueWord(b.revenueBasis),
      });
    }

    if (left.grade === 'B' || right.grade === 'B') {
      addFlag('SINGLE_SOURCE_EVIDENCE', 'CAUTION', {
        left: an,
        right: bn,
        leftGrade: left.grade ?? '—',
        rightGrade: right.grade ?? '—',
      });
    }
  }

  const hasBlocker = flags.some((flag) => flag.severity === 'BLOCKER');
  const verdict: PairVerdict = hasBlocker ? 'BLOCKED' : flags.length > 0 ? 'CAUTION' : 'ALIGNED';

  let summary: string;
  if (verdict === 'ALIGNED') {
    summary = translate(locale, 'engine.pair.aligned');
  } else if (verdict === 'BLOCKED') {
    summary = bothUsable
      ? translate(locale, 'engine.pair.blockedUsable')
      : translate(locale, 'engine.pair.blockedUnavailable');
  } else {
    summary = translate(
      locale,
      flags.length === 1 ? 'engine.pair.cautionOne' : 'engine.pair.cautionMany',
      { count: flags.length },
    );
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
