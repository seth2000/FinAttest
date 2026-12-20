import { useMemo, useState } from 'react';
import { CircleAlert, Plus } from 'lucide-react';
import { evaluateDraftFormula } from '../core/engine';
import { formatMetricValue } from '../core/format';
import type { CompiledView, Dataset, FormulaUnit } from '../core/types';
import { EvidenceBadge, SectionHeading, reasonShort, statusWord } from './shared';

const PRESETS: {
  id: string;
  label: string;
  expression: string;
  unit: FormulaUnit;
}[] = [
  {
    id: 'standard',
    label: 'Standard EBITDA',
    expression: 'OPERATING_PROFIT + DEPRECIATION + AMORTISATION',
    unit: 'currency',
  },
  {
    id: 'add-back',
    label: 'Add back impairment',
    expression: 'OPERATING_PROFIT + DEPRECIATION + AMORTISATION + IMPAIRMENT',
    unit: 'currency',
  },
  {
    id: 'margin',
    label: 'Draft margin',
    expression: '(OPERATING_PROFIT + DEPRECIATION + AMORTISATION) / REVENUE * 100',
    unit: 'percent',
  },
];

const TOKEN_ORDER = [
  'OPERATING_PROFIT',
  'DEPRECIATION',
  'AMORTISATION',
  'IMPAIRMENT',
  'REVENUE',
  'GROSS_PROFIT',
  'COST_OF_SALES',
];

export function FormulaLab({ data, view }: { data: Dataset; view: CompiledView }) {
  const [expression, setExpression] = useState(PRESETS[0].expression);
  const [unit, setUnit] = useState<FormulaUnit>('currency');
  const evaluation = useMemo(
    () => evaluateDraftFormula(data, view, { expression, unit }),
    [data, view, expression, unit],
  );
  const activePreset = PRESETS.find(
    (preset) => preset.expression === expression && preset.unit === unit,
  );
  const tokenLabels = new Map(data.taxonomy.map((item) => [item.id, item.label]));

  const addToken = (identifier: string) => {
    const base = expression.trimEnd();
    const needsOperator = base.length > 0 && !/[+\-*/,(]$/.test(base);
    setExpression(`${base}${needsOperator ? ' + ' : ' '}${identifier}`);
  };

  return (
    <section className="section formula-section" id="formula-lab">
      <div className="container">
        <SectionHeading
          index="04"
          kicker="The formula sandbox"
          title={
            <>
              Metrics are data. <em>Change the definition, not the facts.</em>
            </>
          }
          intro="Edit a formula and it runs over the same reported facts with the same evidence gates. Nothing is published or saved. A draft can reveal a definition, but it cannot turn a conflict into a number."
        />

        <div className="lab-shell">
          <div className="lab-editor">
            <div className="lab-editor-top">
              <span className="lab-label">Draft formula</span>
              <span className="lab-local">Local only · unsaved</span>
            </div>
            <label className="code-label" htmlFor="draft-formula">
              Expression
            </label>
            <div className={`code-field ${evaluation.error ? 'has-error' : ''}`}>
              <span className="code-prompt" aria-hidden="true">
                ƒ
              </span>
              <textarea
                id="draft-formula"
                value={expression}
                onChange={(event) => setExpression(event.target.value)}
                spellCheck={false}
                rows={3}
                aria-invalid={Boolean(evaluation.error)}
                aria-describedby="draft-formula-help"
                data-testid="draft-formula-input"
              />
            </div>
            {evaluation.error ? (
              <p className="formula-error" id="draft-formula-help" role="alert">
                <CircleAlert size={15} aria-hidden="true" />
                {evaluation.error}
              </p>
            ) : (
              <p className="formula-help" id="draft-formula-help">
                Supports item and metric IDs, numbers, + − × ÷ and parentheses. No functions or
                scripts.
              </p>
            )}

            <div className="lab-controls">
              <div className="preset-chips" role="group" aria-label="Example formulas">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-chip ${activePreset?.id === preset.id ? 'is-active' : ''}`}
                    aria-pressed={activePreset?.id === preset.id}
                    onClick={() => {
                      setExpression(preset.expression);
                      setUnit(preset.unit);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="unit-control" role="group" aria-label="Output unit">
                <span>Output</span>
                <button
                  type="button"
                  className={unit === 'currency' ? 'is-active' : ''}
                  aria-pressed={unit === 'currency'}
                  onClick={() => setUnit('currency')}
                >
                  Currency
                </button>
                <button
                  type="button"
                  className={unit === 'percent' ? 'is-active' : ''}
                  aria-pressed={unit === 'percent'}
                  onClick={() => setUnit('percent')}
                >
                  Percent
                </button>
              </div>
            </div>

            <div className="token-bank">
              <span className="token-bank-label">Append an item</span>
              <div className="token-list">
                {TOKEN_ORDER.map((identifier) => (
                  <button
                    key={identifier}
                    type="button"
                    className="token-button"
                    onClick={() => addToken(identifier)}
                    title={`Append + ${identifier}`}
                  >
                    <Plus size={12} aria-hidden="true" />
                    {tokenLabels.get(identifier)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lab-results" aria-live="polite">
            <div className="lab-results-head">
              <div>
                <span className="lab-label">Live result</span>
                <h3>Across this snapshot</h3>
              </div>
              <span className="lab-gate-stamp">Same evidence gates</span>
            </div>

            {evaluation.error ? (
              <div className="lab-empty">
                <CircleAlert size={22} aria-hidden="true" />
                <strong>The draft did not run.</strong>
                <p>Fix the expression to see results. Existing saved metrics are unchanged.</p>
              </div>
            ) : (
              <div className="lab-result-list">
                {evaluation.results.map(({ companyId, result }) => {
                  const companyView = view.companies.find((item) => item.company.id === companyId)!;
                  return (
                    <div className="lab-result-row" key={companyId}>
                      <div className="lab-result-company">
                        <strong>{companyView.company.shortName}</strong>
                        <small>
                          {companyView.event.period.label} · {companyView.event.presentationCurrency}
                        </small>
                      </div>
                      {result.status === 'OK' ? (
                        <div className="lab-result-ok">
                          <strong>
                            {formatMetricValue(result.value!, result.unit, result.currency)}
                          </strong>
                          <EvidenceBadge grade={result.grade} compact />
                        </div>
                      ) : (
                        <div className="lab-result-blocked" title={result.message}>
                          <strong>{statusWord(result)}</strong>
                          <small>{reasonShort(result)}</small>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="lab-foot">
              {unit === 'currency'
                ? 'Currency output is shown in each issuer’s reporting currency. No FX conversion.'
                : 'Percent output is a ratio inside one issuer. It is not an industry-normalised measure.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
