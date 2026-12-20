import { ArrowUpRight, Check, Clock3, Minus } from 'lucide-react';
import type { CompiledView, Dataset } from '../core/types';
import { formatDateShort, formatMetricValue, humanizeEnum } from '../core/format';
import { localizeEvent, localizeManifest } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import { storyCopy } from '../i18n/story';
import {
  EvidenceBadge,
  RichTitle,
  SectionHeading,
  reasonShort,
  statusWord,
} from './shared';
import { SiteFooter } from './SiteFooter';

export function ProjectStory({
  data,
  view,
  onOpenCompany,
}: {
  data: Dataset;
  view: CompiledView;
  onOpenCompany: (companyId: string) => void;
}) {
  const { locale } = useI18n();
  const copy = storyCopy[locale];
  const manifest = localizeManifest(data.manifest, locale);
  const repo = manifest.repositoryUrl.replace(/\/$/, '');
  const planUrl = `${repo}/blob/main/docs/${
    locale === 'zh-CN' ? 'PLAN.zh-CN.md' : 'PLAN.md'
  }`;
  const validationUrl = `${repo}/blob/main/docs/VALIDATION.md`;
  const issuesUrl = `${repo}/issues`;
  const usable = view.stats.usableByMetric.EBITDA_STD ?? 0;

  return (
    <div className="story-page" id="about">
      <section className="story-hero">
        <div className="hero-grid-bg" aria-hidden="true" />
        <div className="container story-hero-grid">
          <div className="story-hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              {copy.hero.eyebrow}
            </div>
            <h1>
              {copy.hero.titleLead}
              <br />
              <em>{copy.hero.titleEm}</em>
            </h1>
            <p className="story-hero-lead">{copy.hero.lead}</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#decision">
                {copy.hero.primaryCta}
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <a className="text-link" href={planUrl} target="_blank" rel="noreferrer">
                {copy.hero.secondaryCta}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
            <p className="hero-notice">{manifest.notice}</p>
          </div>

          <aside className="case-file story-dossier" aria-label={copy.hero.dossierAria}>
            <div className="case-file-top">
              <span>{copy.hero.dossierKicker}</span>
              <span className="synthetic-stamp">{copy.hero.dossierBadge}</span>
            </div>
            <div className="story-stage">
              <strong className="story-stage-value">{copy.hero.stageValue}</strong>
              <p className="story-stage-label">{copy.hero.stageLabel}</p>
            </div>
            <dl className="case-file-ledger">
              <div>
                <dt>{copy.hero.usableLabel}</dt>
                <dd>
                  {String(usable).padStart(2, '0')} / {String(view.stats.companies).padStart(2, '0')}
                </dd>
              </div>
              <div>
                <dt>{copy.hero.factLabel}</dt>
                <dd>{String(view.stats.factsKnown).padStart(2, '0')}</dd>
              </div>
              <div>
                <dt>{copy.hero.conflictLabel}</dt>
                <dd>{String(view.stats.conflictedFacts).padStart(2, '0')}</dd>
              </div>
            </dl>
            <div className="case-file-foot">
              <span>
                <Clock3 size={14} aria-hidden="true" />
                {copy.hero.snapshotLabel} · {formatDateShort(view.asOf, locale)}
              </span>
              <span>{manifest.version}</span>
            </div>
          </aside>
        </div>

        <div className="container story-principles" aria-label={copy.hero.dossierAria}>
          {copy.principles.map((principle, index) => (
            <div className="story-principle" key={principle.title}>
              <span className="signal-index">0{index + 1}</span>
              <div>
                <strong>{principle.title}</strong>
                <span>{principle.body}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section story-section" id="about-why">
        <div className="container">
          <SectionHeading
            index="01"
            kicker={copy.why.kicker}
            title={<RichTitle text={`${copy.why.titleLead}|${copy.why.titleEm}`} />}
            intro={copy.why.intro}
          />

          <div className="story-problem-grid">
            {copy.why.problems.map((problem, index) => (
              <article className="story-problem-card" key={problem.tag}>
                <div className="story-card-top">
                  <span className="story-tag">{problem.tag}</span>
                  <span className="story-card-num">0{index + 1}</span>
                </div>
                <h3>{problem.title}</h3>
                <p>{problem.body}</p>
              </article>
            ))}
          </div>

          <figure className="story-quote">
            <blockquote>“{copy.why.quote}”</blockquote>
            <figcaption>{copy.why.quoteBy}</figcaption>
          </figure>
        </div>
      </section>

      <section className="section story-section" id="about-now">
        <div className="container">
          <SectionHeading
            index="02"
            kicker={copy.now.kicker}
            title={<RichTitle text={`${copy.now.titleLead}|${copy.now.titleEm}`} />}
            intro={copy.now.intro}
          />

          <div className="story-now-grid">
            <article className="story-panel story-panel--delivered">
              <span className="story-panel-kicker">{copy.now.deliveredKicker}</span>
              <h3>{copy.now.deliveredTitle}</h3>
              <div className="story-feature-list">
                {copy.now.capabilities.map((item) => (
                  <div className="story-feature" key={item.title}>
                    <span className="story-feature-mark">
                      <Check size={14} aria-hidden="true" />
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </article>

            <article className="story-panel story-panel--limits">
              <span className="story-panel-kicker">{copy.now.limitsKicker}</span>
              <h3>{copy.now.limitsTitle}</h3>
              <div className="story-feature-list">
                {copy.now.limits.map((item) => (
                  <div className="story-feature" key={item.title}>
                    <span className="story-feature-mark">
                      <Minus size={14} aria-hidden="true" />
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <div className="story-proof-panel">
            <div className="story-proof-head">
              <div>
                <span className="story-panel-kicker">{copy.now.proofKicker}</span>
                <h3>{copy.now.proofTitle}</h3>
                <p>{copy.now.proofIntro}</p>
              </div>
              <a className="story-text-link" href="#working-paper">
                {copy.now.proofCta}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>

            <div className="story-proof-grid">
              {view.companies.map((company) => {
                const result = company.derived.EBITDA_STD;
                const localizedEvent = localizeEvent(company.event, locale);
                return (
                  <button
                    type="button"
                    className={`story-proof-card status-${result.status.toLowerCase()}`}
                    key={company.company.id}
                    onClick={() => onOpenCompany(company.company.id)}
                    data-testid={`story-proof-${company.company.id}`}
                  >
                    <span className="story-proof-company">{company.company.shortName}</span>
                    <span className="story-proof-context">
                      {localizedEvent.period.label} · {humanizeEnum(company.event.template, locale)} ·{' '}
                      {company.event.presentationCurrency}
                    </span>
                    <span className="story-proof-result">
                      {result.status === 'OK' ? (
                        <>
                          <span className="story-proof-value">
                            {formatMetricValue(result.value!, result.unit, result.currency)}
                          </span>
                          <EvidenceBadge grade={result.grade} />
                        </>
                      ) : (
                        <>
                          <span className="story-proof-value">
                            {statusWord(result, locale)}
                          </span>
                          <span className="story-proof-reason">{reasonShort(result, locale)}</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="story-proof-footnote">{copy.now.proofFootnote}</p>
          </div>
        </div>
      </section>

      <section className="section story-section" id="about-next">
        <div className="container">
          <SectionHeading
            index="03"
            kicker={copy.roadmap.kicker}
            title={<RichTitle text={`${copy.roadmap.titleLead}|${copy.roadmap.titleEm}`} />}
            intro={copy.roadmap.intro}
          />

          <div className="story-roadmap">
            {copy.roadmap.phases.map((phase) => (
              <article
                className="story-phase"
                data-state={phase.state}
                key={phase.code}
                data-testid={`story-phase-${phase.code}`}
              >
                <div className="story-phase-meta">
                  <span className="story-phase-code">{phase.code}</span>
                  <span className="story-phase-status">{phase.status}</span>
                  <span className="story-phase-when">{phase.when}</span>
                </div>
                <div className="story-phase-main">
                  <h3>{phase.title}</h3>
                  <p>{phase.body}</p>
                </div>
                <div className="story-phase-gate">
                  <span>{copy.roadmap.gateLabel}</span>
                  <p>{phase.gate}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="story-guardrail">
            <span className="story-guardrail-mark" aria-hidden="true">
              !
            </span>
            <div>
              <strong>{copy.roadmap.guardrailTitle}</strong>
              <p>{copy.roadmap.guardrail}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section story-section story-join-section" id="about-join">
        <div className="container">
          <SectionHeading
            index="04"
            kicker={copy.join.kicker}
            title={<RichTitle text={`${copy.join.titleLead}|${copy.join.titleEm}`} />}
            intro={copy.join.intro}
          />

          <div className="story-audience-grid">
            {copy.join.audiences.map((audience) => (
              <article className="story-audience-card" key={audience.tag}>
                <span className="story-audience-tag">{audience.tag}</span>
                <h3>{audience.title}</h3>
                <p>{audience.ask}</p>
              </article>
            ))}
          </div>

          <div className="story-cta-panel">
            <div className="story-cta-copy">
              <span className="story-cta-kicker">{copy.join.ctaKicker}</span>
              <h3>{copy.join.ctaTitle}</h3>
              <p>{copy.join.ctaBody}</p>
            </div>
            <div className="story-cta-actions">
              <a className="button button-lime" href="#decision">
                {copy.join.primaryCta}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              <div className="story-cta-links">
                <a href={planUrl} target="_blank" rel="noreferrer">
                  {copy.join.planCta}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
                <a href={validationUrl} target="_blank" rel="noreferrer">
                  {copy.join.validationCta}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
                <a href={issuesUrl} target="_blank" rel="noreferrer">
                  {copy.join.feedbackCta}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
          <p className="story-join-note">{copy.join.note}</p>
        </div>
      </section>

      <div className="container story-closing">
        <blockquote>“{copy.closing.quote}”</blockquote>
        <cite>{copy.closing.by}</cite>
      </div>

      <SiteFooter data={data} />
    </div>
  );
}
