import { ArrowDown, ArrowUpRight, Clock3 } from 'lucide-react';
import { formatDateShort } from '../core/format';
import type { CompiledView, Dataset } from '../core/types';
import { localizeManifest } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';

export function Hero({
  data,
  view,
  metricId,
}: {
  data: Dataset;
  view: CompiledView;
  metricId: string;
}) {
  const { locale, t } = useI18n();
  const manifest = localizeManifest(data.manifest, locale);
  const metric = view.companies[0]?.derived[metricId];
  const usable = view.stats.usableByMetric[metricId] ?? 0;
  const factLabel = t(
    view.stats.factsKnown === 1 ? 'hero.factOne' : 'hero.factMany',
    { count: view.stats.factsKnown },
  );

  return (
    <section className="hero" id="top">
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="container hero-inner">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            {manifest.eyebrow}
          </div>
          <h1>
            {t('hero.titleLine1')}
            <br />
            <em>{t('hero.titleLine2')}</em>
          </h1>
          <p className="hero-description">{manifest.description}</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#decision">
              {t('hero.explore')}
              <ArrowDown size={16} aria-hidden="true" />
            </a>
            <a className="text-link" href="#method">
              {t('hero.limits')}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
          <p className="hero-notice">{manifest.notice}</p>
        </div>

        <aside className="case-file" aria-label={t('hero.caseFileAria')}>
          <div className="case-file-top">
            <span>{t('hero.caseFile')}</span>
            <span className="synthetic-stamp">{t('hero.syntheticData')}</span>
          </div>
          <div className="case-file-main">
            <div className="case-file-number">
              <span className="number-strong">{String(usable).padStart(2, '0')}</span>
              <span className="number-total"> / {String(view.stats.companies).padStart(2, '0')}</span>
            </div>
            <p className="case-file-caption">
              {t('hero.usableCaption', { metric: metric?.shortName ?? 'value' })}
            </p>
          </div>
          <dl className="case-file-ledger">
            <div>
              <dt>{t('hero.uniqueFilings')}</dt>
              <dd>{String(view.stats.activeFilings).padStart(2, '0')}</dd>
            </div>
            <div>
              <dt>{t('hero.factsWithEvidence')}</dt>
              <dd>{String(view.stats.factsKnown).padStart(2, '0')}</dd>
            </div>
            <div>
              <dt>{t('hero.conflictsFlagged')}</dt>
              <dd>{String(view.stats.conflictedFacts).padStart(2, '0')}</dd>
            </div>
          </dl>
          <div className="case-file-foot">
            <span>
              <Clock3 size={14} aria-hidden="true" />
              {t('hero.snapshotKnownAt', { date: formatDateShort(view.asOf, locale) })}
            </span>
            <span>{factLabel}</span>
          </div>
          <div className="case-file-cut" aria-hidden="true" />
        </aside>
      </div>

      <div className="container signal-strip" aria-label={t('hero.signalAria')}>
        <div className="signal-item">
          <span className="signal-index">01</span>
          <div>
            <strong>{t('hero.signal1Title')}</strong>
            <span>{t('hero.signal1Desc')}</span>
          </div>
        </div>
        <div className="signal-item">
          <span className="signal-index">02</span>
          <div>
            <strong>{t('hero.signal2Title')}</strong>
            <span>{t('hero.signal2Desc')}</span>
          </div>
        </div>
        <div className="signal-item">
          <span className="signal-index">03</span>
          <div>
            <strong>{t('hero.signal3Title')}</strong>
            <span>{t('hero.signal3Desc')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
