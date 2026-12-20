import { ArrowUpRight } from 'lucide-react';
import type { Dataset } from '../core/types';
import { localizeManifest } from '../i18n/data';
import { useI18n } from '../i18n/I18nContext';
import { BrandMark } from './icons';

export function SiteFooter({ data }: { data: Dataset }) {
  const { locale, t } = useI18n();
  const manifest = localizeManifest(data.manifest, locale);
  const repo = manifest.repositoryUrl.replace(/\/$/, '');

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <BrandMark size={28} />
          <strong>FinAttest</strong>
          <span>{t('footer.tagline')}</span>
        </div>
        <p className="footer-notice">{manifest.notice}</p>
        <div className="footer-meta">
          <span>
            {t('footer.pack', { version: manifest.version, releasedAt: manifest.releasedAt })}
          </span>
          <a href={repo} target="_blank" rel="noreferrer">
            {t('footer.source')}
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
