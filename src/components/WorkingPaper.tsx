import { useState } from 'react';
import { Check, CircleAlert, FileText, Minus } from 'lucide-react';
import {
  formatDateShort,
  formatMillions,
  formatMillionUnit,
  formatMetricValue,
  humanizeEnum,
} from '../core/format';
import {
  localizeChangeNote,
  localizeEvent,
  localizeFiling,
} from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';
import type {
  CheckStatus,
  CompanyView,
  CompiledView,
  Dataset,
  FactResult,
  ObservationComparison,
} from '../core/types';
import { FormulaLine } from './FormulaLine';
import {
  EvidenceBadge,
  RichTitle,
  SectionHeading,
  reasonShort,
  statusWord,
} from './shared';

function CheckIcon({ status }: { status: CheckStatus }) {
  if (status === 'PASSED') return <Check size={16} aria-hidden="true" />;
  if (status === 'FAILED' || status === 'BLOCKED') {
    return <CircleAlert size={16} aria-hidden="true" />;
  }
  return <Minus size={16} aria-hidden="true" />;
}

function SourceCard({ comparison }: { comparison: ObservationComparison }) {
  const { locale, t } = useI18n();
  const { observation, agrees, isPrimary, deltaFromPrimaryPct } = comparison;
  const filing = localizeFiling(comparison.filing, locale);
  const tone = isPrimary ? 'primary' : agrees ? 'corroborating' : 'conflict';
  const label = isPrimary
    ? t('paper.sourcePrimary')
    : agrees
      ? t('paper.sourceAgrees')
      : t('paper.sourceDisagrees');
  const decimals = Number.isInteger(observation.amount) ? 0 : 1;
  const reported = observation.amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 1,
  });

  return (
    <div className={`source-card source-${tone}`}>
      <div className="source-card-top">
        <span className="source-role">{label}</span>
        <span className="synthetic-excerpt">{t('paper.syntheticExcerpt')}</span>
      </div>
      <h4>{filing.title}</h4>
      <p className="source-meta">
        {t('paper.sourceMeta', {
          kind: humanizeEnum(filing.kind, locale),
          tier: humanizeEnum(filing.sourceTier, locale),
          date: formatDateShort(filing.publishedAt, locale),
        })}
      </p>
      <div className="source-location">
        <span>
          {t('paper.page', { page: observation.page })} · {observation.section}
        </span>
        <span>{humanizeEnum(observation.method, locale)}</span>
      </div>
      <div className="source-reported">
        <span>{observation.label}</span>
        <strong>
          {reported} <small>{formatMillionUnit(observation.currency, locale)}</small>
        </strong>
      </div>
      <blockquote>“{observation.excerpt}”</blockquote>
      <div className="source-card-foot">
        <code>{filing.id}</code>
        {isPrimary ? (
          <span>{t('paper.selectedByVersion')}</span>
        ) : (
          <span className={agrees ? 'delta-ok' : 'delta-bad'}>
            {t('paper.delta', {
              pct: deltaFromPrimaryPct?.toFixed(2) ?? '0.00',
              status: t(agrees ? 'paper.withinTolerance' : 'paper.outsideTolerance'),
            })}
          </span>
        )}
      </div>
    </div>
  );
}

function EvidenceFile({ fact }: { fact: FactResult }) {
  const { locale, t } = useI18n();
  const { evidence } = fact;
  return (
    <div className="evidence-file">
      <div className="evidence-file-head">
        <div>
          <span className="mini-kicker">{t('paper.evidenceFile')}</span>
          <h3>{fact.itemName}</h3>
        </div>
        <EvidenceBadge grade={evidence.grade} label={evidence.label} />
      </div>
      <p className="evidence-summary">
        {evidence.summary} {t('paper.tolerance', { pct: evidence.tolerancePct.toFixed(2) })}
      </p>
      {evidence.status === 'CONFLICT' && (
        <div className="conflict-callout" role="note">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{t('paper.conflictExcluded')}</span>
        </div>
      )}
      <div className="source-stack">
        {evidence.observations.map((comparison) => (
          <SourceCard
            key={`${comparison.filing.id}-${comparison.observation.page}`}
            comparison={comparison}
          />
        ))}
      </div>
      <div className="revision-block">
        <span className="mini-kicker">{t('paper.revisionHistory')}</span>
        {fact.history.length > 1 ? (
          <div className="revision-list">
            {fact.history.map((revision) => (
              <div
                key={revision.version}
                className={`revision-row ${
                  revision.version === fact.version ? 'is-current' : ''
                }`}
              >
                <span className="revision-version">v{revision.version}</span>
                <div>
                  <strong>
                    {t('paper.knownFrom', {
                      date: formatDateShort(revision.knownFrom, locale),
                    })}
                    {revision.version === fact.version ? ` · ${t('paper.selected')}` : ''}
                  </strong>
                  <p>
                    {localizeChangeNote(revision.logicalId, revision.changeNote, locale) ??
                      t('paper.initialVersion')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="no-revisions">{t('paper.noOtherRevision')}</p>
        )}
      </div>
    </div>
  );
}

function CompanyWorkPaper({
  data,
  company,
  metricId,
}: {
  data: Dataset;
  company: CompanyView;
  metricId: string;
}) {
  const { locale, t } = useI18n();
  const { event, company: issuer, filings, facts, checks } = company;
  const localizedEvent = localizeEvent(event, locale);
  const metric = company.derived[metricId];
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  const conflictLeaf = metric.leaves.find((leaf) => leaf.evidence.status === 'CONFLICT');
  const preferredItem = conflictLeaf?.item ?? metric.leaves[0]?.item ?? facts[0]?.item ?? null;
  const effectiveItem =
    selectedItem && facts.some((fact) => fact.item === selectedItem)
      ? selectedItem
      : preferredItem;
  const selectedFact = facts.find((fact) => fact.item === effectiveItem) ?? null;
  const leafItems = new Set(metric.leaves.map((leaf) => leaf.item));
  const factsLabel = t(facts.length === 1 ? 'paper.factOne' : 'paper.factMany', {
    count: facts.length,
  });

  return (
    <article className="workpaper" aria-label={t('paper.workingPaperAria', { name: issuer.name })}>
      <header className="paper-head">
        <div className="paper-head-copy">
          <span className="paper-kicker">{t('paper.reportingEvent', { id: event.id })}</span>
          <h3>{issuer.name}</h3>
          <p>{localizedEvent.contextNote}</p>
          <div className="event-tags">
            <span>
              {t('paper.templateTag', { template: humanizeEnum(event.template, locale) })}
            </span>
            <span>{humanizeEnum(event.accountingBasis, locale)}</span>
            <span>{humanizeEnum(event.expenseView, locale)}</span>
            <span>{humanizeEnum(event.revenueBasis, locale)}</span>
          </div>
        </div>
        <div className="paper-period">
          <span>{t('paper.reportingPeriod')}</span>
          <strong>{localizedEvent.period.label}</strong>
          <small>
            {formatDateShort(event.period.start, locale)} →{' '}
            {formatDateShort(event.period.end, locale)}
          </small>
        </div>
      </header>

      <div className={`formula-panel metric-${metric.status.toLowerCase()}`}>
        <div className="formula-main">
          <div className="formula-copy">
            <div className="formula-kicker">
              {t('paper.derivedMetric')}
              <span>{metric.metricId} · v{metric.version}</span>
            </div>
            <h3>{metric.name}</h3>
            <p>{metric.description}</p>
          </div>
          <div className="formula-readout">
            <span className="readout-kicker">
              {metric.status === 'OK' ? t('paper.calculatedValue') : t('paper.result')}
            </span>
            {metric.status === 'OK' ? (
              <strong className="readout-value">
                {formatMetricValue(metric.value!, metric.unit, metric.currency)}
              </strong>
            ) : (
              <strong className="readout-status">{statusWord(metric, locale)}</strong>
            )}
            <p>
              {metric.status === 'OK'
                ? `${metric.message} ${t('paper.evidenceGradeSuffix', {
                    grade: metric.grade ?? '',
                  })}`
                : metric.message}
            </p>
            {metric.status !== 'OK' && (
              <span className="readout-reason">{reasonShort(metric, locale)}</span>
            )}
          </div>
        </div>

        {metric.status !== 'NOT_APPLICABLE' && (
          <div className="formula-equation-wrap">
            <span className="equation-label">
              {t('paper.formula')} <code>{metric.expression}</code>
            </span>
            <FormulaLine data={data} company={company} metric={metric} />
          </div>
        )}
      </div>

      <div className="paper-body">
        <div className="paper-column inputs-column">
          <div className="paper-column-head">
            <div>
              <span className="mini-kicker">{t('paper.reportedInputs')}</span>
              <h3>{t('paper.whatWentIn')}</h3>
            </div>
            <span className="column-count">{factsLabel}</span>
          </div>

          {facts.length > 0 ? (
            <div className="fact-table">
              <div className="fact-row fact-header" aria-hidden="true">
                <span>{t('paper.tableItem')}</span>
                <span>{t('paper.tableNormalised')}</span>
                <span>{t('paper.tableEvidence')}</span>
                <span />
              </div>
              {facts.map((fact) => (
                <button
                  key={fact.logicalId}
                  type="button"
                  className={`fact-row fact-button ${
                    selectedFact?.item === fact.item ? 'is-selected' : ''
                  }`}
                  onClick={() => setSelectedItem(fact.item)}
                  aria-pressed={selectedFact?.item === fact.item}
                  data-testid={`fact-row-${fact.item}`}
                >
                  <span className="fact-item">
                    <strong>
                      {leafItems.has(fact.item) && (
                        <span
                          className="fact-used-dot"
                          title={t('paper.usedInMetric')}
                          aria-label={t('paper.usedInMetric')}
                        />
                      )}
                      {fact.itemName}
                    </strong>
                    <small>
                      {t('paper.knownAt', {
                        version: fact.version,
                        date: formatDateShort(fact.knownFrom, locale),
                      })}
                    </small>
                  </span>
                  <span className="fact-amount">
                    {formatMillions(fact.amount, fact.currency)}
                  </span>
                  <EvidenceBadge grade={fact.evidence.grade} compact />
                  <span className="fact-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-inputs">
              <FileText size={22} aria-hidden="true" />
              <strong>{t('paper.emptyInputsTitle')}</strong>
              <p>
                {event.template === 'BANK'
                  ? t('paper.emptyInputsBank')
                  : t('paper.emptyInputsNoFacts')}
              </p>
            </div>
          )}

          <div className="checks-block">
            <div className="mini-kicker">{t('paper.validationGates')}</div>
            {checks.map((check) => (
              <div
                className={`check-row check-${check.status.toLowerCase()}`}
                key={check.rule.id}
                data-testid={`check-${check.rule.id}`}
              >
                <span className="check-icon">
                  <CheckIcon status={check.status} />
                </span>
                <div>
                  <div className="check-title">
                    <strong>{check.rule.name}</strong>
                    <span>{t(`check.${check.status}` as MessageKey)}</span>
                  </div>
                  <p>
                    {check.status === 'NOT_RUN' && check.facts.length === 0
                      ? t('paper.checkNotRunSnapshot')
                      : check.detail}
                  </p>
                </div>
              </div>
            ))}
            <p className="checks-note">{t('paper.checksNote')}</p>
          </div>
        </div>

        <div className="paper-column evidence-column">
          {selectedFact ? (
            <EvidenceFile fact={selectedFact} />
          ) : (
            <div className="empty-evidence">
              <span className="mini-kicker">{t('paper.evidenceFile')}</span>
              <FileText size={24} aria-hidden="true" />
              <strong>{t('paper.emptyEvidenceTitle')}</strong>
              <p>{t('paper.emptyEvidenceDesc')}</p>
            </div>
          )}
        </div>
      </div>

      <footer className="filing-rail">
        <div className="rail-block">
          <span className="mini-kicker">{t('paper.listingsOneIssuer')}</span>
          <div className="listing-detail-row">
            {company.listings.map((listing) => (
              <span
                className={`listing-detail ${listing.primary ? 'is-primary' : ''}`}
                key={`${listing.exchangeCode}:${listing.ticker}`}
                title={t('paper.listingsTitle', {
                  exchange: listing.exchange,
                  currency: listing.tradingCurrency,
                })}
              >
                <strong>
                  {listing.exchangeCode}:{listing.ticker}
                </strong>
                <small>{listing.tradingCurrency}</small>
                {listing.primary && <em>{t('paper.primary')}</em>}
              </span>
            ))}
          </div>
        </div>
        <div className="rail-block rail-filings">
          <span className="mini-kicker">{t('paper.filingsKnown')}</span>
          {filings.length > 0 ? (
            <div className="filing-chip-row">
              {filings.map((filing) => {
                const localizedFiling = localizeFiling(filing, locale);
                return (
                  <span
                    key={filing.id}
                    className={`filing-chip ${
                      filing.corpus === 'DUPLICATE' ? 'is-duplicate' : ''
                    }`}
                    title={
                      filing.corpus === 'DUPLICATE'
                        ? t('paper.duplicateTitle', {
                            original: filing.duplicateOf ?? '',
                            hash: filing.contentHash,
                          })
                        : t('paper.filingTitle', {
                            title: localizedFiling.title,
                            hash: filing.contentHash,
                          })
                    }
                  >
                    <FileText size={14} aria-hidden="true" />
                    <span>
                      <strong>{humanizeEnum(filing.kind, locale)}</strong>
                      <small>
                        {filing.corpus === 'DUPLICATE'
                          ? t('paper.duplicateOf', { original: filing.duplicateOf ?? '' })
                          : `${formatDateShort(filing.publishedAt, locale)} · ${humanizeEnum(
                              filing.sourceTier,
                              locale,
                            )}`}
                      </small>
                    </span>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="no-filings">{t('paper.noFilings')}</p>
          )}
        </div>
      </footer>
    </article>
  );
}

export function WorkingPaper({
  data,
  view,
  metricId,
  companyId,
  onCompanyChange,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
  companyId: string;
  onCompanyChange: (companyId: string) => void;
}) {
  const { locale, t } = useI18n();
  const company = view.companies.find((item) => item.company.id === companyId) ?? view.companies[0];

  return (
    <section className="section working-paper-section" id="working-paper">
      <div className="container">
        <SectionHeading
          index="03"
          kicker={t('section.paper.kicker')}
          title={<RichTitle text={t('section.paper.title')} />}
          intro={t('section.paper.intro')}
        />

        <div className="workpaper-tabs" role="tablist" aria-label={t('paper.chooseIssuerAria')}>
          {view.companies.map((item) => {
            const result = item.derived[metricId];
            return (
              <button
                key={item.company.id}
                type="button"
                role="tab"
                aria-selected={item.company.id === company.company.id}
                className={`workpaper-tab ${
                  item.company.id === company.company.id ? 'is-active' : ''
                }`}
                onClick={() => onCompanyChange(item.company.id)}
                data-testid={`workpaper-tab-${item.company.id}`}
              >
                <span className="tab-name">{item.company.shortName}</span>
                <span className={`tab-status status-${result.status.toLowerCase()}`}>
                  {result.status === 'OK'
                    ? formatMetricValue(result.value!, result.unit, result.currency)
                    : statusWord(result, locale)}
                </span>
              </button>
            );
          })}
        </div>

        <CompanyWorkPaper
          key={`${company.company.id}-${view.asOf}-${metricId}`}
          data={data}
          company={company}
          metricId={metricId}
        />
      </div>
    </section>
  );
}
