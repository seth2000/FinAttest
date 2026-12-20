import { ArrowUpRight, BookOpen } from 'lucide-react';
import ocrConfigJson from '../../data/ocr-config.json';
import type { OcrConfig } from '../core/ocr';
import { localizeManifest } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';
import { BrandMark } from './icons';
import { RichTitle, SectionHeading } from './shared';
import type { Dataset } from '../core/types';

const ocrConfig = ocrConfigJson as OcrConfig;

const DOC_LINKS: { file: string; kicker: MessageKey; title: MessageKey }[] = [
  { file: 'docs/PLAN.md', kicker: 'method.docPlanKicker', title: 'method.docPlanTitle' },
  { file: 'docs/DATA_GUIDE.md', kicker: 'method.docDataKicker', title: 'method.docDataTitle' },
  {
    file: 'docs/VALIDATION.md',
    kicker: 'method.docValidationKicker',
    title: 'method.docValidationTitle',
  },
  { file: 'docs/OCR.md', kicker: 'method.docOcrKicker', title: 'method.docOcrTitle' },
];

const PROOF_KEYS = [1, 2, 3, 4, 5] as const;

export function MethodSection({ data }: { data: Dataset }) {
  const { locale, t } = useI18n();
  const manifest = localizeManifest(data.manifest, locale);
  const repo = manifest.repositoryUrl.replace(/\/$/, '');

  return (
    <>
      <section className="section method-section" id="method">
        <div className="container">
          <SectionHeading
            index="05"
            kicker={t('section.method.kicker')}
            title={<RichTitle text={t('section.method.title')} />}
            intro={t('section.method.intro')}
          />

          <div className="method-grid">
            <article className="method-card method-card-evidenced">
              <div className="method-card-top">
                <span className="method-kicker">{t('method.evidencedKicker')}</span>
                <span className="method-number">01</span>
              </div>
              <h3>{t('method.provesTitle')}</h3>
              <ul>
                {PROOF_KEYS.map((number) => (
                  <li key={number}>
                    <strong>
                      {t(`method.proof${number}Title` as MessageKey)}
                    </strong>{' '}
                    {t(`method.proof${number}Desc` as MessageKey)}
                  </li>
                ))}
              </ul>
            </article>

            <article className="method-card method-card-excluded">
              <div className="method-card-top">
                <span className="method-kicker">{t('method.excludedKicker')}</span>
                <span className="method-number">02</span>
              </div>
              <h3>{t('method.excludesTitle')}</h3>
              <ul>
                {PROOF_KEYS.map((number) => (
                  <li key={number}>
                    <strong>
                      {t(`method.exclude${number}Title` as MessageKey)}
                    </strong>{' '}
                    {t(`method.exclude${number}Desc` as MessageKey)}
                  </li>
                ))}
              </ul>
            </article>
          </div>

          <div className="ocr-boundary">
            <div className="ocr-boundary-copy">
              <span className="method-kicker">{t('ocr.kicker')}</span>
              <h3>
                <RichTitle text={t('ocr.title')} />
              </h3>
              <p>{t('ocr.intro')}</p>
              <a
                className="ocr-doc-link"
                href={`${repo}/blob/main/${
                  locale === 'zh-CN' ? 'docs/OCR.zh-CN.md' : 'docs/OCR.md'
                }`}
                target="_blank"
                rel="noreferrer"
              >
                {t('ocr.exampleLink')}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
            <div className="ocr-status-card">
              <div className="ocr-status-line">
                <span className={`ocr-status-dot ${ocrConfig.enabled ? 'is-on' : ''}`} />
                <strong>{t(ocrConfig.enabled ? 'ocr.statusOn' : 'ocr.statusOff')}</strong>
              </div>
              <dl className="ocr-status-facts">
                <div>
                  <dt>{t('ocr.provider')}</dt>
                  <dd>{ocrConfig.provider}</dd>
                </div>
                <div>
                  <dt>{t('ocr.timeout')}</dt>
                  <dd>{t('ocr.seconds', { value: ocrConfig.timeoutMs / 1000 })}</dd>
                </div>
                <div>
                  <dt>{t('ocr.minConfidence')}</dt>
                  <dd>{ocrConfig.minConfidence.toFixed(2)}</dd>
                </div>
              </dl>
              <div className="ocr-status-file">
                <span>{t('ocr.configFile')}</span>
                <code>data/ocr-config.json</code>
              </div>
              <div className="ocr-status-foot">
                <span>{t('ocr.browserCalls')}</span>
                <span>{t('ocr.cliOnly')}</span>
              </div>
            </div>
          </div>

          <div className="method-links-wrap">
            <div className="method-links-head">
              <BookOpen size={17} aria-hidden="true" />
              <span>{t('method.goDeeper')}</span>
            </div>
            <div className="method-links">
              {DOC_LINKS.map((link) => (
                <a
                  className="doc-link"
                  href={`${repo}/blob/main/${link.file}`}
                  target="_blank"
                  rel="noreferrer"
                  key={link.file}
                >
                  <span className="doc-link-copy">
                    <small>{t(link.kicker)}</small>
                    <strong>{t(link.title)}</strong>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <BrandMark size={28} />
            <strong>FinAttest</strong>
            <span>{t('footer.tagline')}</span>
          </div>
          <p className="footer-notice">{manifest.notice}</p>
          <div className="footer-meta">
            <span>{t('footer.pack', { version: manifest.version, releasedAt: manifest.releasedAt })}</span>
            <a href={repo} target="_blank" rel="noreferrer">
              {t('footer.source')}
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
