import { useEffect, useState } from 'react';
import { GeneralView } from './settings/GeneralView';
import { QuitDialog } from './app/QuitDialog';
import { CloseHintDialog } from './app/CloseHintDialog';
import { LifecycleBanners } from './app/LifecycleBanners';
import { HarnessesView } from './settings/HarnessesView';
import { PricesView } from './settings/PricesView';
import { ProjectsView } from './projects/ProjectsView';
import { NotificationSettings } from './settings/NotificationSettings';
import { Icon } from './ui/Icon';

// Two screens: the projects workspace (default) and Settings (#settings). Settings sections: General (first, also at
// #settings), Notifications (#settings/notifications), Harnesses (#settings/harnesses) and Prices (#settings/prices).
type Screen = 'projects' | 'settings';
type Section = 'general' | 'notifications' | 'harnesses' | 'prices';

const SECTIONS: { key: Section; href: string; label: string }[] = [
  { key: 'general', href: '#settings', label: 'General' },
  { key: 'notifications', href: '#settings/notifications', label: 'Notifications' },
  { key: 'harnesses', href: '#settings/harnesses', label: 'Harnesses' },
  { key: 'prices', href: '#settings/prices', label: 'Prices' },
];

function currentScreen(): Screen {
  const hash = window.location.hash;
  return hash === '#settings' || hash.startsWith('#settings/') ? 'settings' : 'projects';
}

function currentSection(): Section {
  if (window.location.hash === '#settings/notifications') return 'notifications';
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

  // A clicked notification or tray item (012) leaves Settings; the projects view then takes the request.
  useEffect(
    () =>
      window.seh.app.onOpenRequest(() => {
        if (currentScreen() === 'settings') window.location.hash = '#projects';
      }),
    [],
  );

  if (screen === 'projects') {
    return (
      <div className="app">
        <h1 className="visually-hidden">SE Harness</h1>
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
      <div className="settings-layout">
        <div className="settings-sidebar">
          <a className="settings-link" href="#projects">
            <Icon name="back" />
            <span>Back to projects</span>
          </a>
          <h1>Settings</h1>
          <nav aria-label="Settings sections">
            <ul>
              {SECTIONS.map((s) => (
                <li key={s.key}>
                  <a className="settings-link" href={s.href} aria-current={section === s.key ? 'page' : undefined}>
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <main className={section === 'prices' ? 'settings-content settings-content--wide' : 'settings-content'}>
          {section === 'general' ? (
            <GeneralView />
          ) : section === 'notifications' ? (
            <NotificationSettings />
          ) : section === 'harnesses' ? (
            <HarnessesView />
          ) : (
            <PricesView />
          )}
        </main>
      </div>
      <QuitDialog />
      <CloseHintDialog />
    </div>
  );
}
