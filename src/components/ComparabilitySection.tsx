import { ArrowLeftRight, ChevronDown, Info } from 'lucide-react';
import { formatMetricValue } from '../core/format';
import { comparePair } from '../core/engine';
import type { CompiledView, Dataset } from '../core/types';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';
import { RichTitle, SectionHeading, reasonShort, statusWord } from './shared';

export function ComparabilitySection({
  data,
  view,
  metricId,
  leftId,
  rightId,
  onLeftChange,
  onRightChange,
  onSwap,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
  leftId: string;
  rightId: string;
  onLeftChange: (id: string) => void;
  onRightChange: (id: string) => void;
  onSwap: () => void;
}) {
  const { locale, t } = useI18n();
  const pair = comparePair(data, view, leftId, rightId, metricId);
  const leftView = view.companies.find((item) => item.company.id === leftId)!;
  const rightView = view.companies.find((item) => item.company.id === rightId)!;
  const metricName = leftView.derived[metricId].name;
  const severityCounts = {
    blockers: pair.flags.filter((flag) => flag.severity === 'BLOCKER').length,
    cautions: pair.flags.filter((flag) => flag.severity === 'CAUTION').length,
  };
  const verdictLabel = t(`lens.verdict.${pair.verdict}` as MessageKey);
  const verdictHeadline = t(`lens.headline.${pair.verdict}` as MessageKey);
  const blockerCount = t(
    severityCounts.blockers === 1 ? 'lens.blockerOne' : 'lens.blockerMany',
    { count: severityCounts.blockers },
  );
  const cautionCount = t(
    severityCounts.cautions === 1 ? 'lens.cautionOne' : 'lens.cautionMany',
    { count: severityCounts.cautions },
  );

  return (
    <section className="section comparability-section" id="comparability">
      <div className="container">
        <SectionHeading
          index="02"
          kicker={t('section.lens.kicker')}
          title={<RichTitle text={t('section.lens.title')} />}
          intro={t('section.lens.intro')}
        />

        <div className="lens-board">
          <div className="lens-topbar">
            <div className="pair-selectors">
              <label className="pair-select">
                <span className="pair-select-label">{t('lens.issuerA')}</span>
                <span className="select-shell">
                  <select
                    aria-label={t('lens.issuerA')}
                    value={leftId}
                    onChange={(event) => onLeftChange(event.target.value)}
                  >
                    {view.companies.map((item) => (
                      <option key={item.company.id} value={item.company.id}>
                        {item.company.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </label>
              <button
                type="button"
                className="swap-button"
                onClick={onSwap}
                aria-label={t('lens.swapAria')}
              >
                <ArrowLeftRight size={17} aria-hidden="true" />
              </button>
              <label className="pair-select">
                <span className="pair-select-label">{t('lens.issuerB')}</span>
                <span className="select-shell">
                  <select
                    aria-label={t('lens.issuerB')}
                    value={rightId}
                    onChange={(event) => onRightChange(event.target.value)}
                  >
                    {view.companies.map((item) => (
                      <option key={item.company.id} value={item.company.id}>
                        {item.company.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </label>
            </div>
            <div className="lens-topic">
              <span>{t('lens.question')}</span>
              <strong>{metricName}</strong>
              <small>v{leftView.derived[metricId].version}</small>
            </div>
          </div>

          <div className="lens-body">
            <div className={`lens-verdict tone-${pair.verdict.toLowerCase()}`}>
              <div className="verdict-topline">
                <span className="verdict-chip">{verdictLabel}</span>
                <span className="verdict-rule">{t('lens.report')}</span>
              </div>
              <h3>{verdictHeadline}</h3>
              <p className="verdict-summary">{pair.summary}</p>

              <div className="lens-values">
                {[leftView, rightView].map((companyView, index) => {
                  const result = index === 0 ? pair.left : pair.right;
                  const side = index === 0 ? 'A' : 'B';
                  return (
                    <div className="lens-value" key={`${side}-${companyView.company.id}`}>
                      <span className="lens-value-side">{side}</span>
                      <span className="lens-value-company">{companyView.company.shortName}</span>
                      {result.status === 'OK' ? (
                        <>
                          <strong className="lens-value-number">
                            {formatMetricValue(result.value!, result.unit, result.currency)}
                          </strong>
                          <span className="lens-value-foot">
                            {result.unit === 'currency'
                              ? t('lens.native', { currency: result.currency ?? '' })
                              : t('lens.percent')}{' '}
                            · {t('lens.evidence', { grade: result.grade ?? '' })}
                          </span>
                        </>
                      ) : (
                        <>
                          <strong className="lens-value-number is-status">
                            {statusWord(result, locale)}
                          </strong>
                          <span className="lens-value-foot">
                            {reasonShort(result, locale)}
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lens-flags">
              <div className="lens-flags-head">
                <h3>{t('lens.whatBetween')}</h3>
                <span className="lens-flag-count">
                  {pair.flags.length === 0
                    ? t('lens.noTrackedDifferences')
                    : `${blockerCount}${t('lens.countSeparator')}${cautionCount}`}
                </span>
              </div>

              {pair.flags.length > 0 ? (
                <div className="flag-list">
                  {pair.flags.map((flag) => (
                    <div
                      className={`flag-row flag-${flag.severity.toLowerCase()}`}
                      key={flag.code}
                      data-testid={`flag-${flag.code}`}
                    >
                      <div className="flag-row-top">
                        <span className="flag-severity">
                          {t(
                            flag.severity === 'BLOCKER'
                              ? 'lens.blocksComparison'
                              : 'lens.cautionLabel',
                          )}
                        </span>
                        <code>{flag.code}</code>
                      </div>
                      <strong>{flag.label}</strong>
                      <p>{flag.detail}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flags-empty">
                  <span className="flags-empty-mark" aria-hidden="true">
                    ✓
                  </span>
                  <div>
                    <strong>{t('lens.noFlagsTitle')}</strong>
                    <p>{t('lens.noFlagsDesc')}</p>
                  </div>
                </div>
              )}

              <p className="lens-note">
                <Info size={15} aria-hidden="true" />
                <span>{t('lens.note')}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
