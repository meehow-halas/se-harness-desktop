import { useEffect, useState } from 'react';
import { GeneralView } from './settings/GeneralView';
import { QuitDialog } from './app/QuitDialog';
import { CloseHintDialog } from './app/CloseHintDialog';
import { LifecycleBanners } from './app/LifecycleBanners';
import { HarnessesView } from './settings/HarnessesView';
import { PricesView } from './settings/PricesView';
import { ProjectsView } from './projects/ProjectsView';

// Two screens: the projects workspace (default) and Settings (#settings). Settings sections: General (first, also at
// #settings) and Harnesses (#settings/harnesses).
type Screen = 'projects' | 'settings';
type Section = 'general' | 'harnesses' | 'prices';

function currentScreen(): Screen {
  const hash = window.location.hash;
  return hash === '#settings' || hash.startsWith('#settings/') ? 'settings' : 'projects';
}

function currentSection(): Section {
  if (window.location.hash === '#settings/harnesses') return 'harnesses';
  if (window.location.hash === '#settings/prices') return 'prices';
  return 'general';
}

export function App() {
  const [screen, setScreen] = useState(currentScreen);
  const [section, setSection] = useState(currentSection);

  useEffect(() => {
    const onHash = () => {
      setScreen(currentScreen());
      setSection(currentSection());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (screen === 'projects') {
    return (
      <div className="app">
        <header className="app-header">
          <h1>SE Harness</h1>
          <a href="#settings">Settings</a>
        </header>
        <LifecycleBanners />
        <main className="projects-main">
          <ProjectsView />
        </main>
        <QuitDialog />
        <CloseHintDialog />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Settings</h1>
        <a href="#projects">Back to projects</a>
      </header>
      <div className="settings-layout">
        <nav aria-label="Settings sections">
          <ul>
            <li>
              <a href="#settings" aria-current={section === 'general' ? 'page' : undefined}>
                General
              </a>
            </li>
            <li>
              <a href="#settings/harnesses" aria-current={section === 'harnesses' ? 'page' : undefined}>
                Harnesses
              </a>
            </li>
            <li>
              <a href="#settings/prices" aria-current={section === 'prices' ? 'page' : undefined}>
                Prices
              </a>
            </li>
          </ul>
        </nav>
        <main>
          {section === 'general' ? <GeneralView /> : section === 'harnesses' ? <HarnessesView /> : <PricesView />}
        </main>
      </div>
      <QuitDialog />
      <CloseHintDialog />
    </div>
  );
}
