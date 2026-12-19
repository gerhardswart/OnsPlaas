import { store } from './game/store';
import { loadFamily, saveFamily, makeCode, cleanCode, isCode } from './family';
import { loadLook, saveLook } from './save';
import { Remote } from './net/remote';
import { friendlyError, isOnlineConfigured } from './net/firebase';

/**
 * The family screen: your name, and whether this device plays on a shared family
 * farm (start one, or join with a family code) or on its own. Built in plain HTML
 * so typing works well on every phone keyboard.
 */

const CSS = `
#fam{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:16px;overflow:auto;
  background:linear-gradient(#9fd3e8 0,#d7eef2 40%,#8cc66b 40%,#6fae52 100%);font-family:Fredoka,system-ui,sans-serif;color:#2b2118;touch-action:pan-y}
#fam .card{width:min(460px,100%);background:#fff8ea;border-radius:24px;padding:22px 20px;box-shadow:0 6px 0 rgba(0,0,0,.15)}
#fam h1{margin:0 0 2px;font-size:34px;line-height:1.05}
#fam p{margin:6px 0 14px;font-size:16px;line-height:1.4;color:#5b4a37}
#fam label{display:block;font-weight:600;margin:14px 0 6px;font-size:16px}
#fam input{width:100%;box-sizing:border-box;font:600 18px Fredoka,system-ui,sans-serif;padding:12px 14px;border-radius:14px;border:2px solid #d9cba9;background:#fff;color:#2b2118}
#fam input:focus{outline:3px solid #e0533d;outline-offset:1px}
#fam input.code{text-transform:uppercase;letter-spacing:.18em;text-align:center}
#fam button{display:block;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:25px;font:700 18px Fredoka,system-ui,sans-serif;cursor:pointer;
  background:#c8553d;color:#fff8ea;box-shadow:0 4px 0 rgba(0,0,0,.18)}
#fam button.alt{background:#eadfc8;color:#2b2118}
#fam button.link{background:none;box-shadow:none;color:#5b4a37;text-decoration:underline;font-weight:600;font-size:16px;min-height:44px}
#fam button:disabled{opacity:.6}
#fam button:focus-visible{outline:3px solid #2b2118;outline-offset:2px}
#fam .or{display:flex;align-items:center;gap:10px;margin:16px 0 2px;color:#8a7a62;font-weight:600}
#fam .or::before,#fam .or::after{content:"";flex:1;height:2px;background:#eadfc8}
#fam .row{display:flex;gap:8px;align-items:stretch}
#fam .row input{flex:1}
#fam .row button{width:auto;padding:0 20px;margin-top:0}
#fam .big{font-size:42px;font-weight:700;letter-spacing:.2em;text-align:center;background:#fff;border-radius:16px;padding:12px 6px;margin:8px 0}
#fam .err{color:#b3261e;font-weight:600;min-height:1.2em;margin-top:10px}
#fam .small{font-size:14px;color:#7a6a52}
`;

type Done = () => void;

let root: HTMLDivElement | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const k of kids) e.append(k);
  return e;
}

function mount() {
  if (!document.getElementById('fam-css')) {
    document.head.append(el('style', { id: 'fam-css', textContent: CSS }));
  }
  root?.remove();
  root = el('div', { id: 'fam' });
  document.body.append(root);
  return root;
}

function unmount() {
  root?.remove();
  root = null;
}

function myLook() {
  const look = loadLook();
  return { name: look.name || 'Farmer', critter: look.critter, scarf: look.scarf };
}

/** Connect to the saved family farm, if there is one. Never throws. */
export async function reconnect(): Promise<string | null> {
  const fam = loadFamily();
  if (!fam || fam.mode !== 'online' || !fam.code || !isOnlineConfigured()) return null;
  try {
    await store.goOnline(fam.code, myLook());
    return null;
  } catch (e) {
    return friendlyError(e);
  }
}

/** Show the family screen. Calls `done` once the player has chosen. */
export function showFamilySetup(done: Done) {
  const fam = loadFamily();
  const look = loadLook();
  const r = mount();
  const card = el('div', { className: 'card' });
  r.append(card);

  const name = el('input', { id: 'fam-name', value: look.name, maxLength: 16, placeholder: 'e.g. Ouma, Pieter, Mom' })
  name.setAttribute('autocomplete', 'nickname');
  const err = el('div', { className: 'err', role: 'alert' });
  const saveName = () => {
    const l = loadLook();
    l.name = name.value.trim().slice(0, 16);
    saveLook(l);
    return l.name;
  };
  const needName = () => {
    if (saveName()) return true;
    err.textContent = 'Please type your name first, so the family knows who did what.';
    name.focus();
    return false;
  };

  card.append(
    el('h1', { textContent: 'Ons Plaas' }),
    el('p', { textContent: 'One farm for the whole family. Everyone plays on their own phone or computer, whenever it suits them.' }),
    el('label', { htmlFor: 'fam-name', textContent: 'Your name' }),
    name,
  );

  if (fam?.mode === 'online' && fam.code) {
    // Already on a family farm: show the code and the options to change
    card.append(
      el('label', { textContent: 'Your family code' }),
      el('div', { className: 'big', textContent: fam.code }),
      copyButton(fam.code),
      el('button', {
        textContent: "Let's farm!",
        onclick: () => {
          if (!needName()) return;
          store.setMe(myLook());
          unmount();
          done();
        },
      }),
    );
  } else {
    const start = el('button', {
      textContent: 'Start a new family farm',
      onclick: async () => {
        if (!needName()) return;
        await busy([start, join], err, async () => {
          let code = makeCode();
          for (let i = 0; i < 3; i++) {
            try {
              await Remote.create(code, store.sharedSnapshot());
              break;
            } catch (e) {
              if ((e as Error).message !== 'code-taken') throw e;
              code = makeCode();
            }
          }
          saveFamily({ mode: 'online', code });
          await store.goOnline(code, myLook());
          store.remote?.post('started the family farm', 'event');
          showCreated(code, done);
        });
      },
    });
    card.append(start);
  }

  card.append(el('div', { className: 'or', textContent: fam?.mode === 'online' ? 'or join a different farm' : 'or' }));
  const code = el('input', { id: 'fam-code', className: 'code', maxLength: 8, placeholder: 'ABC234', autocomplete: 'off', inputMode: 'text' });
  code.setAttribute('autocapitalize', 'characters');
  code.setAttribute('aria-label', 'Family code');
  code.oninput = () => (code.value = cleanCode(code.value));
  const join = el('button', {
    textContent: 'Join',
    onclick: async () => {
      if (!needName()) return;
      const c = cleanCode(code.value);
      if (!isCode(c)) {
        err.textContent = 'A family code has 6 letters and numbers, like K7M2QX.';
        code.focus();
        return;
      }
      await busy([join], err, async () => {
        if (!(await Remote.exists(c))) {
          err.textContent = 'No family farm has that code. Check it with whoever started the farm.';
          return;
        }
        saveFamily({ mode: 'online', code: c });
        await store.goOnline(c, myLook());
        store.remote?.post('joined the family farm', 'event');
        unmount();
        done();
      });
    },
  });
  card.append(el('label', { htmlFor: 'fam-code', textContent: 'Family code from another player' }), el('div', { className: 'row' }, code, join));

  card.append(
    err,
    el('button', {
      className: 'link',
      textContent: fam?.mode === 'online' ? 'Leave the family farm and play on this device only' : 'Just play on this device for now',
      onclick: () => {
        saveName();
        saveFamily({ mode: 'local' });
        store.goLocal();
        unmount();
        done();
      },
    }),
  );
  if (!isOnlineConfigured()) err.textContent = 'Family farms are not set up yet, so you can play on this device.';
  setTimeout(() => (look.name ? undefined : name.focus()), 50);
}

function showCreated(code: string, done: Done) {
  const r = mount();
  const card = el('div', { className: 'card' });
  r.append(card);
  card.append(
    el('h1', { textContent: 'Your family farm is ready!' }),
    el('p', { textContent: 'Share this code with your family. On their phone or computer they open Ons Plaas, tap Join and type it in.' }),
    el('div', { className: 'big', textContent: code }),
    copyButton(code),
    el('p', { className: 'small', textContent: 'You can see the code again any time: tap the Family button on the farm.' }),
    el('button', {
      textContent: "Let's farm!",
      onclick: () => {
        unmount();
        done();
      },
    }),
  );
}

function copyButton(code: string) {
  const b = el('button', { className: 'alt', textContent: 'Copy code' });
  b.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      b.textContent = 'Copied!';
    } catch {
      b.textContent = `Code: ${code}`;
    }
    setTimeout(() => (b.textContent = 'Copy code'), 2000);
  };
  return b;
}

async function busy(buttons: HTMLButtonElement[], err: HTMLElement, fn: () => Promise<void>) {
  const labels = buttons.map((b) => b.textContent);
  buttons.forEach((b) => {
    b.disabled = true;
  });
  buttons[0].textContent = 'Connecting…';
  err.textContent = '';
  try {
    await fn();
  } catch (e) {
    err.textContent = friendlyError(e);
  } finally {
    buttons.forEach((b, i) => {
      b.disabled = false;
      b.textContent = labels[i];
    });
  }
}
