import { useState } from 'react';

export function App() {
  const [reply, setReply] = useState('not called');

  return (
    <main className="app">
      <h1>SE Harness</h1>
      <button type="button" onClick={() => void window.seh.ping().then(setReply)}>
        Ping main process
      </button>
      <p>
        Main process replied: <output>{reply}</output>
      </p>
    </main>
  );
}
