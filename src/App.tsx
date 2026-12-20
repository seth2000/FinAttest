import { useEffect, useMemo, useState } from 'react';
import { dataset, validateDataset } from './core/dataset';
import { compileView } from './core/engine';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { CompareSection } from './components/CompareSection';
import { ComparabilitySection } from './components/ComparabilitySection';
import { WorkingPaper } from './components/WorkingPaper';
import { FormulaLab } from './components/FormulaLab';
import { MethodSection } from './components/MethodSection';
import { ProjectStory } from './components/ProjectStory';
import type { AppPage } from './core/types';
import { localizePresets } from './i18n/data';
import { useI18n } from './i18n/I18nContext';
import { storyCopy } from './i18n/story';

function pageFromHash(hash: string): AppPage {
  return hash === '#about' || hash.startsWith('#about-') ? 'about' : 'workbench';
}

export default function App() {
  const { locale, t } = useI18n();
  const story = storyCopy[locale];
  const [page, setPage] = useState<AppPage>(() => pageFromHash(window.location.hash));
  const presets = useMemo(() => localizePresets(dataset.manifest.presets, locale), [locale]);
  const [presetId, setPresetId] = useState(presets[0].id);
  const [metricId, setMetricId] = useState('EBITDA_STD');
  const [selectedCompanyId, setSelectedCompanyId] = useState('GRP_MRDN');
  const [leftId, setLeftId] = useState('GRP_MRDN');
  const [rightId, setRightId] = useState('GRP_CFF');

  const integrityErrors = useMemo(() => validateDataset(dataset), []);
  const preset = presets.find((candidate) => candidate.id === presetId) ?? presets[0];
  const view = useMemo(() => compileView(dataset, preset.at, locale), [preset.at, locale]);
  const currentView = useMemo(
    () => compileView(dataset, dataset.manifest.defaultAsOf, locale),
    [locale],
  );
  const isCurrentSnapshot = preset.at === dataset.manifest.defaultAsOf;

  useEffect(() => {
    document.title = page === 'about' ? story.metaTitle : t('meta.title');
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) {
      description.content = page === 'about' ? story.hero.lead : t('meta.description');
    }
  }, [page, story, t]);

  useEffect(() => {
    let previousHash = window.location.hash;

    const moveToHash = (hash: string, behavior: ScrollBehavior) => {
      if (!hash || hash === '#top' || hash === '#workbench' || hash === '#about') {
        window.scrollTo({ top: 0, behavior });
        return;
      }
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start', behavior });
    };

    if (previousHash) {
      window.requestAnimationFrame(() => moveToHash(previousHash, 'auto'));
    }

    const onHashChange = () => {
      const hash = window.location.hash;
      const nextPage = pageFromHash(hash);
      const previousPage = pageFromHash(previousHash);
      previousHash = hash;
      setPage(nextPage);

      if (nextPage !== previousPage) {
        // Wait for the new page to render before moving to its anchor.
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => moveToHash(hash, 'auto'));
        });
      } else if (
        (nextPage === 'workbench' && (hash === '#top' || hash === '#workbench')) ||
        (nextPage === 'about' && hash === '#about')
      ) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (integrityErrors.length > 0) {
    return (
      <main className="integrity-failure">
        <div className="container">
          <span className="eyebrow">{t('integrity.eyebrow')}</span>
          <h1>{t('integrity.title')}</h1>
          <p>
            {t('integrity.desc').split('data/')[0]}
            <code>data/</code>
            {t('integrity.desc').split('data/')[1]}
          </p>
          <ul>
            {integrityErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      </main>
    );
  }

  const openWorkingPaper = (companyId: string) => {
    setSelectedCompanyId(companyId);
    window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('working-paper')?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  };

  const openCompanyFromStory = (companyId: string) => {
    setSelectedCompanyId(companyId);
    window.location.hash = '#working-paper';
  };

  const changeLeft = (companyId: string) => {
    if (companyId === rightId) setRightId(leftId);
    setLeftId(companyId);
  };

  const changeRight = (companyId: string) => {
    if (companyId === leftId) setLeftId(rightId);
    setRightId(companyId);
  };

  return (
    <>
      <Header
        presets={presets}
        presetId={preset.id}
        onPresetChange={setPresetId}
        page={page}
      />
      <main>
        {page === 'about' ? (
          <ProjectStory
            data={dataset}
            view={currentView}
            onOpenCompany={openCompanyFromStory}
          />
        ) : (
          <>
            <Hero data={dataset} view={view} metricId={metricId} />
            <CompareSection
              data={dataset}
              view={view}
              metricId={metricId}
              onMetricChange={setMetricId}
              selectedCompanyId={selectedCompanyId}
              onOpenCompany={openWorkingPaper}
              isCurrentSnapshot={isCurrentSnapshot}
            />
            <ComparabilitySection
              data={dataset}
              view={view}
              metricId={metricId}
              leftId={leftId}
              rightId={rightId}
              onLeftChange={changeLeft}
              onRightChange={changeRight}
              onSwap={() => {
                setLeftId(rightId);
                setRightId(leftId);
              }}
            />
            <WorkingPaper
              data={dataset}
              view={view}
              metricId={metricId}
              companyId={selectedCompanyId}
              onCompanyChange={setSelectedCompanyId}
            />
            <FormulaLab data={dataset} view={view} />
            <MethodSection data={dataset} />
          </>
        )}
      </main>
    </>
  );
}
