import { ChevronDown, Clock3 } from 'lucide-react';
import { BrandMark } from './icons';
import type { ManifestPreset } from '../core/types';

const NAV_ITEMS = [
  { href: '#decision', label: 'Compare' },
  { href: '#comparability', label: 'Comparability' },
  { href: '#working-paper', label: 'Working paper' },
  { href: '#formula-lab', label: 'Formula lab' },
  { href: '#method', label: 'Method' },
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
  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href="#top">
          <BrandMark />
          <span className="brand-word">FinAttest</span>
          <span className="brand-version">v0.1</span>
        </a>

        <nav className="primary-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <label className="snapshot-control">
          <span className="snapshot-label">
            <Clock3 size={14} aria-hidden="true" />
            As known at
          </span>
          <span className="snapshot-select">
            <select
              aria-label="Point-in-time snapshot"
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
