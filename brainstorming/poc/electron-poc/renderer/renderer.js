// PoC renderer: xterm 6.0.0 + addony. Wyniki -> window.poc.report (main -> results-<mode>.json).
(async () => {
  const R = (k, v) => window.poc.report(k, v);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const g = {
    Terminal: window.Terminal, FitAddon: window.FitAddon, WebglAddon: window.WebglAddon,
    SearchAddon: window.SearchAddon, WebLinksAddon: window.WebLinksAddon, SerializeAddon: window.SerializeAddon,
  };
  R('3_globals', Object.fromEntries(Object.entries(g).map(([k, v]) => [k, typeof v])));
  const T = g.Terminal;
  const term = new T({ fontSize: 13, scrollback: 5000, allowProposedApi: true });
  const fit = new g.FitAddon.FitAddon(); term.loadAddon(fit);
  const search = new g.SearchAddon.SearchAddon(); term.loadAddon(search);
  const links = new g.WebLinksAddon.WebLinksAddon(); term.loadAddon(links);
  const ser = new g.SerializeAddon.SerializeAddon(); term.loadAddon(ser);
  term.open(document.getElementById('t'));
  fit.fit();
  term.onResize(({ cols, rows }) => window.poc.resize(cols, rows));
  term.onData((d) => window.poc.write(d));
  window.poc.onData((d) => term.write(d));
  R('3_build_open_fit', { ok: true, cols: term.cols, rows: term.rows, webgl2Available: !!document.createElement('canvas').getContext('webgl2') });

  let loss = null;
  try {
    const webgl = new g.WebglAddon.WebglAddon();
    webgl.onContextLoss(() => { loss = 'fired'; webgl.dispose(); });
    term.loadAddon(webgl);
    R('3_webgl_load', { ok: true });
  } catch (e) { R('3_webgl_load', { ok: false, err: String(e).slice(0, 200) }); }

  await wait(1200);
  const text = () => ser.serialize();
  const sendLine = async (s) => { window.poc.write(s + '\r'); await wait(500); };

  await sendLine('echo XTERM_OK_123');
  R('3_io_roundtrip_pty', { ok: (await text()).includes('XTERM_OK_123') });

  await sendLine('printf "\\033[31mRED_LINE\\033[0m\\n"');
  R('3_serialize_sgr', { ok: (await text()).includes('RED_LINE') });

  R('3_search', { findNext_XTERM: search.findNext('XTERM_OK_123'), findNext_missing: search.findNext('NOPE_NOT_HERE') });

  await sendLine('echo https://example.com/poc-link');
  R('3_web_links', { addonLoaded: true, note: 'DOM hover/klik nie sprawdzony automatycznie; patrz screenshot' });

  // WebGL context loss -> DOM fallback
  const canvases = [...document.querySelectorAll('canvas')];
  const probeEvents = [];
  for (const c of canvases) c.addEventListener('webglcontextlost', () => probeEvents.push('lost@' + (c.className || c.tagName)));
  let lost = 0; const ctxs = [];
  for (const c of canvases) {
    const gl = c.getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_lose_context');
    if (ext) { ctxs.push({ gl, ext, c }); ext.loseContext(); lost++; }
  }
  await wait(300);
  const isLostAfter300 = ctxs.map((x) => x.gl.isContextLost());
  await wait(4500); // addon czeka 3 s na restore przed onContextLoss
  R('3_webgl_context_loss', { canvasesWithWebgl: lost, isContextLostAt300ms: isLostAfter300, lossEventFired: loss, note: 'lossEvent=null => onContextLoss nie odpalił się mimo utraty kontekstu (do weryfikacji)' });
  // Kontrola: czy zdarzenie webglcontextlost w ogóle dochodzi do canvasa
  R('3_webgl_canvas_event_probe', { canvases: canvases.length, canvasClasses: canvases.map((c) => c.className), webglcontextlostOnCanvas: probeEvents });
  await sendLine('echo AFTER_LOSS_OK');
  R('3_after_loss_io', { ok: (await text()).includes('AFTER_LOSS_OK') });

  // Scrollback odtworzony po attach (przykład: pusty przed zapisem)
  R('3_serialize_length', { chars: (await text()).length });
  await wait(500);
  window.poc.done();
})();
