import { HarnessesView } from './settings/HarnessesView';

// Settings shell: section navigation (no tabs). Sections are added by later features in the order
// General (006), Notifications (012), Harnesses (003), Prices (015). Harnesses is the only one for now.
export function App() {
  return (
    <div className="app">
      <header>
        <h1>Settings</h1>
      </header>
      <div className="settings-layout">
        <nav aria-label="Settings sections">
          <ul>
            <li>
              <a href="#harnesses" aria-current="page">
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
