/**
 * The "start the farm over" question. Built in plain HTML so typing works well on every phone
 * keyboard. The password is the family farm code (or the word RESET on a farm on this device only),
 * so nobody wipes the farm by accident.
 */
const CSS = `
#reset{position:fixed;inset:0;z-index:30;display:grid;place-items:center;padding:16px;background:rgba(29,43,31,.6);
  font-family:Fredoka,system-ui,sans-serif;color:#2b2118}
#reset .card{width:min(420px,100%);background:#fff8ea;border-radius:22px;padding:20px;box-shadow:0 6px 0 rgba(0,0,0,.18)}
#reset h2{margin:0 0 8px;font-size:26px}
#reset p{margin:6px 0 12px;font-size:16px;line-height:1.4;color:#5b4a37}
#reset input{width:100%;box-sizing:border-box;font:600 22px Fredoka,system-ui,sans-serif;padding:12px 14px;border-radius:14px;
  border:2px solid #d9cba9;background:#fff;color:#2b2118;text-transform:uppercase;letter-spacing:.18em;text-align:center}
#reset input:focus{outline:3px solid #e0533d;outline-offset:1px}
#reset button{display:block;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:25px;font:700 18px Fredoka,system-ui,sans-serif;cursor:pointer;
  background:#c8553d;color:#fff8ea;box-shadow:0 4px 0 rgba(0,0,0,.18)}
#reset button.alt{background:#eadfc8;color:#2b2118}
#reset .err{color:#b3261e;font-weight:600;min-height:1.3em;margin-top:8px;font-size:15px}
`;

/** Ask for the password, then call `onReset`. `code` is the family farm code, or null on a farm on this device only. */
export function askReset(code: string | null, onReset: () => void, onClose: () => void = () => {}) {
  if (!document.getElementById('reset-css')) {
    const st = document.createElement('style');
    st.id = 'reset-css';
    st.textContent = CSS;
    document.head.append(st);
  }
  document.getElementById('reset')?.remove();
  const want = (code ?? 'RESET').toUpperCase();
  const root = document.createElement('div');
  root.id = 'reset';
  const card = document.createElement('div');
  card.className = 'card';
  const h = document.createElement('h2');
  h.textContent = 'Start the farm over?';
  const p = document.createElement('p');
  p.textContent = `Everything goes back to the start: crops, the storehouse, purrs, Lord Snorbaard's builds and the cats. This is for the whole family. To be sure, type ${
    code ? 'the farm code' : 'the word RESET'
  }.`;
  const input = document.createElement('input');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = 12;
  input.placeholder = code ? 'Farm code' : 'RESET';
  input.setAttribute('aria-label', code ? 'Farm code' : 'Type RESET');
  const err = document.createElement('div');
  err.className = 'err';
  const go = document.createElement('button');
  go.textContent = 'Reset the farm';
  const keep = document.createElement('button');
  keep.className = 'alt';
  keep.textContent = 'Keep playing';
  card.append(h, p, input, err, go, keep);
  root.append(card);
  document.body.append(root);
  setTimeout(() => input.focus(), 50);

  const close = () => {
    root.remove();
    onClose();
  };
  const tryReset = () => {
    if (input.value.trim().toUpperCase() !== want) {
      err.textContent = code ? 'That is not the farm code.' : 'Type RESET to start over.';
      input.select();
      return;
    }
    root.remove();
    onReset();
    onClose();
  };
  go.addEventListener('click', tryReset);
  keep.addEventListener('click', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') tryReset();
    if (e.key === 'Escape') close();
  });
  // Keep the game from seeing taps and keys while the question is open
  for (const ev of ['pointerdown', 'pointerup', 'keydown', 'keyup']) root.addEventListener(ev, (e) => e.stopPropagation());
  root.addEventListener('click', (e) => {
    if (e.target === root) close();
  });
}
