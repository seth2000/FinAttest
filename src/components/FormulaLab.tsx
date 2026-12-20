import { useMemo, useState } from 'react';
import { CircleAlert, Plus } from 'lucide-react';
import { evaluateDraftFormula } from '../core/engine';
import { formatMetricValue } from '../core/format';
import type { CompiledView, Dataset, FormulaUnit } from '../core/types';
import { localizeEvent, localizeTaxonomyItem } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import { localizeFormulaError, type MessageKey } from '../i18n/messages';
import {
  EvidenceBadge,
  RichTitle,
  SectionHeading,
  reasonShort,
  statusWord,
} from './shared';

const PRESETS: {
  id: string;
  labelKey: MessageKey;
  expression: string;
  unit: FormulaUnit;
}[] = [
  {
    id: 'standard',
    labelKey: 'lab.presetStandard',
    expression: 'OPERATING_PROFIT + DEPRECIATION + AMORTISATION',
    unit: 'currency',
  },
  {
    id: 'add-back',
    labelKey: 'lab.presetAddBack',
    expression: 'OPERATING_PROFIT + DEPRECIATION + AMORTISATION + IMPAIRMENT',
    unit: 'currency',
  },
  {
    id: 'margin',
    labelKey: 'lab.presetMargin',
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
  const { locale, t } = useI18n();
  const [expression, setExpression] = useState(PRESETS[0].expression);
  const [unit, setUnit] = useState<FormulaUnit>('currency');
  const evaluation = useMemo(
    () => evaluateDraftFormula(data, view, { expression, unit }),
    [data, view, expression, unit],
  );
  const activePreset = PRESETS.find(
    (preset) => preset.expression === expression && preset.unit === unit,
  );
  const tokenLabels = new Map(
    data.taxonomy.map((item) => [item.id, localizeTaxonomyItem(item, locale).label]),
  );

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
          kicker={t('section.lab.kicker')}
          title={<RichTitle text={t('section.lab.title')} />}
          intro={t('section.lab.intro')}
        />

        <div className="lab-shell">
          <div className="lab-editor">
            <div className="lab-editor-top">
              <span className="lab-label">{t('lab.draft')}</span>
              <span className="lab-local">{t('lab.localOnly')}</span>
            </div>
            <label className="code-label" htmlFor="draft-formula">
              {t('lab.expression')}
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
                {localizeFormulaError(evaluation.error, locale)}
              </p>
            ) : (
              <p className="formula-help" id="draft-formula-help">
                {t('lab.help')}
              </p>
            )}

            <div className="lab-controls">
              <div className="preset-chips" role="group" aria-label={t('lab.presetAria')}>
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
                    {t(preset.labelKey)}
                  </button>
                ))}
              </div>
              <div className="unit-control" role="group" aria-label={t('lab.outputUnitAria')}>
                <span>{t('lab.output')}</span>
                <button
                  type="button"
                  className={unit === 'currency' ? 'is-active' : ''}
                  aria-pressed={unit === 'currency'}
                  onClick={() => setUnit('currency')}
                >
                  {t('lab.currency')}
                </button>
                <button
                  type="button"
                  className={unit === 'percent' ? 'is-active' : ''}
                  aria-pressed={unit === 'percent'}
                  onClick={() => setUnit('percent')}
                >
                  {t('lab.percent')}
                </button>
              </div>
            </div>

            <div className="token-bank">
              <span className="token-bank-label">{t('lab.append')}</span>
              <div className="token-list">
                {TOKEN_ORDER.map((identifier) => (
                  <button
                    key={identifier}
                    type="button"
                    className="token-button"
                    onClick={() => addToken(identifier)}
                    title={t('lab.appendTitle', { id: identifier })}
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
                <span className="lab-label">{t('lab.live')}</span>
                <h3>{t('lab.across')}</h3>
              </div>
              <span className="lab-gate-stamp">{t('lab.sameGates')}</span>
            </div>

            {evaluation.error ? (
              <div className="lab-empty">
                <CircleAlert size={22} aria-hidden="true" />
                <strong>{t('lab.emptyTitle')}</strong>
                <p>{t('lab.emptyDesc')}</p>
              </div>
            ) : (
              <div className="lab-result-list">
                {evaluation.results.map(({ companyId, result }) => {
                  const companyView = view.companies.find((item) => item.company.id === companyId)!;
                  const localizedEvent = localizeEvent(companyView.event, locale);
                  return (
                    <div className="lab-result-row" key={companyId}>
                      <div className="lab-result-company">
                        <strong>{companyView.company.shortName}</strong>
                        <small>
                          {localizedEvent.period.label} · {companyView.event.presentationCurrency}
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
                          <strong>{statusWord(result, locale)}</strong>
                          <small>{reasonShort(result, locale)}</small>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="lab-foot">
              {t(unit === 'currency' ? 'lab.footCurrency' : 'lab.footPercent')}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
