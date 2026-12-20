import { ArrowUpRight, Clock3 } from 'lucide-react';
import {
  formatDateShort,
  formatMetricValue,
  formatMillions,
  formatMoneyCompact,
  formatPercent,
  humanizeEnum,
} from '../core/format';
import { translate } from '../i18n/messages';
import { localizeCompany, localizeEvent, localizeFormula } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import type {
  CompanyView,
  CompiledView,
  Dataset,
  Locale,
  MetricResult,
} from '../core/types';
import {
  EvidenceBadge,
  RichTitle,
  SectionHeading,
  reasonShort,
  statusWord,
} from './shared';

function secondaryLine(
  company: CompanyView,
  result: MetricResult,
  metricId: string,
  locale: Locale,
): string {
  if (result.status === 'MISSING' && company.facts.length === 0) {
    return translate(locale, 'compare.noFactsPublic');
  }
  if (result.status !== 'OK') return result.message;

  if (metricId === 'EBITDA_STD') {
    const margin = company.derived.EBITDA_MARGIN;
    if (margin?.status === 'OK' && margin.value !== null) {
      return translate(locale, 'compare.ebitdaMargin', {
        value: formatPercent(margin.value),
      });
    }
  }
  if (metricId === 'EBITDA_MARGIN') {
    const ebitda = company.derived.EBITDA_STD;
    if (ebitda?.status === 'OK' && ebitda.value !== null) {
      return translate(locale, 'compare.fromEbitda', {
        value: formatMoneyCompact(ebitda.value, ebitda.currency ?? 'USD'),
      });
    }
  }
  if (metricId === 'GROSS_MARGIN') {
    const gross = result.leaves.find((leaf) => leaf.item === 'GROSS_PROFIT');
    const revenue = result.leaves.find((leaf) => leaf.item === 'REVENUE');
    if (gross && revenue) {
      return translate(locale, 'compare.grossLine', {
        gross: formatMillions(gross.amount, gross.currency),
        revenue: formatMillions(revenue.amount, revenue.currency),
      });
    }
  }
  return translate(locale, 'compare.calculatedFromInputs');
}

function IssuerCard({
  company,
  index,
  metricId,
  selected,
  onOpen,
}: {
  company: CompanyView;
  index: number;
  metricId: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const { locale, t } = useI18n();
  const event = localizeEvent(company.event, locale);
  const { listings } = company;
  const issuer = localizeCompany(company.company, locale);
  const result = company.derived[metricId];
  const primaryFirst = [...listings].sort((a, b) => Number(b.primary) - Number(a.primary));
  const visibleListings = primaryFirst.slice(0, 2);
  const hiddenListings = listings.length - visibleListings.length;
  const contextTags = [
    ...new Set([
      humanizeEnum(event.accountingBasis, locale),
      humanizeEnum(event.presentationStandard, locale),
      event.presentationCurrency,
    ]),
  ];

  return (
    <button
      type="button"
      className={`issuer-card status-${result.status.toLowerCase()} ${selected ? 'is-selected' : ''}`}
      onClick={onOpen}
      data-testid={`issuer-card-${issuer.id}`}
    >
      <span className="card-topline">
        <span className="issuer-number">0{index + 1}</span>
        <span className="listing-badges">
          {visibleListings.map((listing) => (
            <span className="listing-badge" key={`${listing.exchangeCode}:${listing.ticker}`}>
              {listing.exchangeCode}:{listing.ticker}
            </span>
          ))}
          {hiddenListings > 0 && <span className="listing-more">+{hiddenListings}</span>}
        </span>
      </span>

      <span className="issuer-heading">
        <span className="issuer-name">{issuer.name}</span>
        <span className="issuer-meta">
          {issuer.hq} · {humanizeEnum(event.template, locale)}
        </span>
      </span>

      <span className="issuer-tags" aria-label={t('compare.contextAria')}>
        {contextTags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </span>

      <span className="issuer-value-area">
        {result.status === 'OK' ? (
          <>
            <span className="issuer-value-line">
              <strong className="issuer-value">
                {formatMetricValue(result.value!, result.unit, result.currency)}
              </strong>
              {result.unit === 'currency' && (
                <span className="issuer-currency">{result.currency}</span>
              )}
            </span>
            <span className="issuer-subline">{secondaryLine(company, result, metricId, locale)}</span>
          </>
        ) : (
          <>
            <span className="issuer-status-value">{statusWord(result, locale)}</span>
            <span className="issuer-subline">{secondaryLine(company, result, metricId, locale)}</span>
          </>
        )}
      </span>

      <span className="issuer-card-bottom">
        {result.status === 'OK' ? (
          <EvidenceBadge grade={result.grade} />
        ) : (
          <span className={`availability availability-${result.status.toLowerCase()}`}>
            <span className="availability-dot" />
            {reasonShort(result, locale)}
          </span>
        )}
        <span className="period-label">
          {event.period.label} · {formatDateShort(event.period.end, locale)}
        </span>
      </span>

      <span className="card-open">
        {t('compare.openPaper')}
        <ArrowUpRight size={16} aria-hidden="true" />
      </span>
    </button>
  );
}

export function CompareSection({
  data,
  view,
  metricId,
  onMetricChange,
  selectedCompanyId,
  onOpenCompany,
  isCurrentSnapshot,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
  onMetricChange: (metricId: string) => void;
  selectedCompanyId: string;
  onOpenCompany: (companyId: string) => void;
  isCurrentSnapshot: boolean;
}) {
  const { locale, t } = useI18n();
  const formulas = [...data.formulas]
    .sort((a, b) => a.order - b.order)
    .map((formula) => localizeFormula(formula, locale));
  const active = formulas.find((formula) => formula.id === metricId);

  return (
    <section className="section decision-section" id="decision">
      <div className="container">
        <SectionHeading
          index="01"
          kicker={t('section.decision.kicker')}
          title={<RichTitle text={t('section.decision.title')} />}
          intro={t('section.decision.intro')}
        />

        <div className="metric-toolbar">
          <div className="metric-tabs" role="group" aria-label={t('compare.metricTabsAria')}>
            {formulas.map((formula) => (
              <button
                key={formula.id}
                type="button"
                className={`metric-tab ${metricId === formula.id ? 'is-active' : ''}`}
                aria-pressed={metricId === formula.id}
                onClick={() => onMetricChange(formula.id)}
                data-testid={`metric-tab-${formula.id}`}
              >
                <span>{formula.id === 'EBITDA_STD' ? 'EBITDA' : formula.name}</span>
                <small>v{formula.version}</small>
              </button>
            ))}
          </div>
          <p className="toolbar-note">
            {t(
              active?.unit === 'currency'
                ? 'compare.toolbarCurrency'
                : 'compare.toolbarPercent',
            )}{' '}
            {t('compare.toolbarSelect')}
          </p>
        </div>

        {!isCurrentSnapshot && (
          <div className="time-travel-banner" role="status">
            <Clock3 size={17} aria-hidden="true" />
            <div>
              <strong>{t('compare.timeTitle', { date: formatDateShort(view.asOf, locale) })}</strong>
              <span>{t('compare.timeDesc')}</span>
            </div>
          </div>
        )}

        <div className="issuer-grid">
          {view.companies.map((company, index) => (
            <IssuerCard
              key={company.company.id}
              company={company}
              index={index}
              metricId={metricId}
              selected={selectedCompanyId === company.company.id}
              onOpen={() => onOpenCompany(company.company.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
