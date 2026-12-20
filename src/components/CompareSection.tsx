import { ArrowUpRight, Clock3 } from 'lucide-react';
import {
  formatDateShort,
  formatMetricValue,
  formatMillions,
  formatMoneyCompact,
  formatPercent,
  humanizeEnum,
} from '../core/format';
import type {
  CompanyView,
  CompiledView,
  Dataset,
  MetricResult,
} from '../core/types';
import { EvidenceBadge, SectionHeading, reasonShort, statusWord } from './shared';

function secondaryLine(company: CompanyView, result: MetricResult, metricId: string): string {
  if (result.status === 'MISSING' && company.facts.length === 0) {
    return 'No facts were public at this snapshot date.';
  }
  if (result.status !== 'OK') return result.message;

  if (metricId === 'EBITDA_STD') {
    const margin = company.derived.EBITDA_MARGIN;
    if (margin?.status === 'OK' && margin.value !== null) {
      return `EBITDA margin ${formatPercent(margin.value)}`;
    }
  }
  if (metricId === 'EBITDA_MARGIN') {
    const ebitda = company.derived.EBITDA_STD;
    if (ebitda?.status === 'OK' && ebitda.value !== null) {
      return `From ${formatMoneyCompact(ebitda.value, ebitda.currency ?? 'USD')} EBITDA`;
    }
  }
  if (metricId === 'GROSS_MARGIN') {
    const gross = result.leaves.find((leaf) => leaf.item === 'GROSS_PROFIT');
    const revenue = result.leaves.find((leaf) => leaf.item === 'REVENUE');
    if (gross && revenue) {
      return `${formatMillions(gross.amount, gross.currency)} gross profit / ${formatMillions(
        revenue.amount,
        revenue.currency,
      )} revenue`;
    }
  }
  return 'Calculated from reported inputs.';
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
  const { event, listings, company: issuer } = company;
  const result = company.derived[metricId];
  const primaryFirst = [...listings].sort((a, b) => Number(b.primary) - Number(a.primary));
  const visibleListings = primaryFirst.slice(0, 2);
  const hiddenListings = listings.length - visibleListings.length;
  const contextTags = [
    ...new Set([
      humanizeEnum(event.accountingBasis),
      humanizeEnum(event.presentationStandard),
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
          {issuer.hq} · {humanizeEnum(event.template)}
        </span>
      </span>

      <span className="issuer-tags" aria-label="Reporting context">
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
            <span className="issuer-subline">{secondaryLine(company, result, metricId)}</span>
          </>
        ) : (
          <>
            <span className="issuer-status-value">{statusWord(result)}</span>
            <span className="issuer-subline">{secondaryLine(company, result, metricId)}</span>
          </>
        )}
      </span>

      <span className="issuer-card-bottom">
        {result.status === 'OK' ? (
          <EvidenceBadge grade={result.grade} />
        ) : (
          <span className={`availability availability-${result.status.toLowerCase()}`}>
            <span className="availability-dot" />
            {reasonShort(result)}
          </span>
        )}
        <span className="period-label">
          {event.period.label} · {formatDateShort(event.period.end)}
        </span>
      </span>

      <span className="card-open">
        Open working paper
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
  const formulas = [...data.formulas].sort((a, b) => a.order - b.order);
  const active = formulas.find((formula) => formula.id === metricId);

  return (
    <section className="section decision-section" id="decision">
      <div className="container">
        <SectionHeading
          index="01"
          kicker="The decision view"
          title={
            <>
              One metric. <em>Four different answers.</em>
            </>
          }
          intro="Standardised EBITDA is the test case. A usable number, a non-answer and a blocked calculation are all valid outcomes — as long as the reason is visible."
        />

        <div className="metric-toolbar">
          <div className="metric-tabs" role="group" aria-label="Choose a metric">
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
            {active?.unit === 'currency'
              ? 'Native currencies only. No FX conversion is applied.'
              : 'Ratios stay within one issuer and one reporting currency.'}{' '}
            Select an issuer to inspect its calculation.
          </p>
        </div>

        {!isCurrentSnapshot && (
          <div className="time-travel-banner" role="status">
            <Clock3 size={17} aria-hidden="true" />
            <div>
              <strong>Point-in-time view · {formatDateShort(view.asOf)}</strong>
              <span>
                Only filings and fact versions public by this date appear. Later revisions are
                hidden, not backfilled.
              </span>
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
