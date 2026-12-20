import { ChevronDown, Clock3 } from 'lucide-react';
import { BrandMark } from './icons';
import type { ManifestPreset } from '../core/types';
import { useI18n } from '../i18n/I18nContext';
import type { MessageKey } from '../i18n/messages';

const NAV_ITEMS: { href: string; key: MessageKey }[] = [
  { href: '#decision', key: 'nav.compare' },
  { href: '#comparability', key: 'nav.comparability' },
  { href: '#working-paper', key: 'nav.workingPaper' },
  { href: '#formula-lab', key: 'nav.formulaLab' },
  { href: '#method', key: 'nav.method' },
];

export function Header({
  presets,
  presetId,
  onPresetChange,
}: {
  presets: ManifestPreset[];
  presetId: string;
  onPresetChange: (presetId: string) => void;
}) {
  const { locale, setLocale, t } = useI18n();

  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href="#top">
          <BrandMark />
          <span className="brand-word">FinAttest</span>
          <span className="brand-version">v0.1</span>
        </a>

        <nav className="primary-nav" aria-label={t('header.navAria')}>
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href}>
              {t(item.key)}
            </a>
          ))}
        </nav>

        <div className="locale-switch" role="group" aria-label={t('header.langAria')}>
          <button
            type="button"
            className={locale === 'en' ? 'is-active' : ''}
            aria-pressed={locale === 'en'}
            onClick={() => setLocale('en')}
            data-testid="locale-en"
          >
            EN
          </button>
          <button
            type="button"
            className={locale === 'zh-CN' ? 'is-active' : ''}
            aria-pressed={locale === 'zh-CN'}
            onClick={() => setLocale('zh-CN')}
            data-testid="locale-zh-CN"
          >
            中文
          </button>
        </div>

        <label className="snapshot-control">
          <span className="snapshot-label">
            <Clock3 size={14} aria-hidden="true" />
            {t('header.asKnownAt')}
          </span>
          <span className="snapshot-select">
            <select
              aria-label={t('header.snapshotAria')}
              value={presetId}
              onChange={(event) => onPresetChange(event.target.value)}
            >
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </span>
        </label>
      </div>
    </header>
  );
}
