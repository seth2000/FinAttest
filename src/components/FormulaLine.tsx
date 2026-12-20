import { tokenizeFormula } from '../core/formula';
import { formatMetricValue, formatMoneyCompact } from '../core/format';
import { localizeFormula, localizeTaxonomyItem } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import type {
  CompanyView,
  Dataset,
  MetricResult,
} from '../core/types';

const OPERATOR_GLYPHS: Record<string, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
  '(': '(',
  ')': ')',
};

export function FormulaLine({
  data,
  company,
  metric,
}: {
  data: Dataset;
  company: CompanyView;
  metric: MetricResult;
}) {
  const { locale, t } = useI18n();
  let tokens;
  try {
    tokens = tokenizeFormula(metric.expression);
  } catch {
    return <code className="equation-raw">{metric.expression}</code>;
  }

  const derivedById = new Map(
    data.formulas.map((formula) => [formula.id, localizeFormula(formula, locale)]),
  );
  const blockedByValidation =
    metric.status === 'BLOCKED' && metric.reasons.includes('VALIDATION_FAILED');

  return (
    <div className="equation-line" aria-label={`${metric.expression} = ${metric.value ?? 'unavailable'}`}>
      {tokens
        .filter((token) => token.type !== 'EOF')
        .map((token, index) => {
          if (token.type === 'IDENTIFIER') {
            const taxonomyItem = data.taxonomy.find((item) => item.id === token.value);
            if (taxonomyItem) {
              const localizedItem = localizeTaxonomyItem(taxonomyItem, locale);
              const leaf = metric.leaves.find((fact) => fact.item === token.value);
              const state = !leaf
                ? blockedByValidation
                  ? 'blocked'
                  : 'missing'
                : leaf.evidence.status === 'CONFLICT'
                  ? 'conflict'
                  : 'ok';
              const display =
                state === 'ok' && leaf
                  ? formatMoneyCompact(leaf.normalizedValue, leaf.currency)
                  : state === 'conflict'
                    ? t('formula.conflict')
                    : state === 'blocked'
                      ? t('formula.blocked')
                      : t('formula.missing');
              return (
                <span
                  className={`equation-term term-${state}`}
                  key={`${token.value}-${index}`}
                  title={localizedItem.definition}
                >
                  <span className="term-label">{localizedItem.label}</span>
                  <span className="term-value">{display}</span>
                </span>
              );
            }

            if (derivedById.has(token.value)) {
              const dependency = company.derived[token.value];
              const state = dependency?.status === 'OK' ? 'ok' : 'missing';
              return (
                <span
                  className={`equation-term term-${state}`}
                  key={`${token.value}-${index}`}
                  title={derivedById.get(token.value)?.description}
                >
                  <span className="term-label">{derivedById.get(token.value)?.shortName}</span>
                  <span className="term-value">
                    {state === 'ok' && dependency?.value !== null && dependency
                      ? formatMetricValue(
                          dependency.value,
                          dependency.unit,
                          dependency.currency,
                        )
                      : t('formula.unavailable')}
                  </span>
                </span>
              );
            }

            return (
              <span className="equation-unknown" key={`${token.value}-${index}`}>
                {token.value}
              </span>
            );
          }

          if (token.type === 'NUMBER') {
            return (
              <span className="equation-number" key={`number-${index}`}>
                {token.value}
              </span>
            );
          }

          return (
            <span className="equation-operator" key={`operator-${index}`}>
              {OPERATOR_GLYPHS[token.value] ?? token.value}
            </span>
          );
        })}
    </div>
  );
}
