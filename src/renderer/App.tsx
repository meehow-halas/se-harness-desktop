import { useEffect, useState } from 'react';
import { HarnessesView } from './settings/HarnessesView';
import { ProjectsView } from './projects/ProjectsView';

// Two screens: the projects workspace (default) and Settings (#settings). Settings sections are added by later features.
function currentScreen(): 'projects' | 'settings' {
  return window.location.hash === '#settings' ? 'settings' : 'projects';
}

export function App() {
  const [screen, setScreen] = useState(currentScreen);

  useEffect(() => {
    const onHash = () => setScreen(currentScreen());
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
        <main className="projects-main">
          <ProjectsView />
        </main>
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
              <a href="#settings" aria-current="page">
                Harnesses
              </a>
            </li>
          </ul>
        </nav>
        <main>
          <HarnessesView />
        </main>
      </div>
    </div>
  );
}
