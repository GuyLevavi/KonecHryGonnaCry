// Run with the game on http://localhost:8020 (npm start) and Playwright installed:
//   node scripts/test-touch.cjs ['iPhone 13 landscape' | 'Pixel 7' | any Playwright device]
// Multi-touch steering test: dispatches real TouchEvents in an emulated phone and checks the moves sent.
const { chromium, devices } = require('playwright');
let fails = 0;
const check = (label, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', label, JSON.stringify(got), ok ? '' : 'want ' + JSON.stringify(want)); };
(async () => {
  const b = await chromium.launch();
  const dev = devices[process.argv[2] || 'iPhone 13 landscape'];
  const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', e => { fails++; console.log('err:', e.message); });
  await p.goto('http://localhost:8020/');
  await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('.profile-tuto').forEach(e => e.remove()));
  await p.fill('input[ng-model="roomName"]', 't' + Date.now() % 10000);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  await p.getByPlaceholder('Choose a name').fill('Guy');
  await p.getByText("I'm done", { exact: false }).evaluate(e => e.click());
  await p.waitForTimeout(800);
  check('room shows touch on', await p.evaluate(() => document.querySelector('.touch h5').innerText.startsWith('Touch controls on')), true);
  check('controls read as taps', await p.evaluate(() => [...document.querySelectorAll('.room-players .control')].map(e => e.innerText.trim())), ['◀ Tap', 'Tap ▶']);
  // toggle off and on again
  await p.tap('.touch button'); await p.waitForTimeout(300);
  check('keyboard after toggle', await p.evaluate(() => [...document.querySelectorAll('.room-players .control')].map(e => e.innerText.trim()).length === 2 && !document.querySelector('.touch h5').innerText.startsWith('Touch')), true);
  await p.tap('.touch button'); await p.waitForTimeout(300);
  await p.fill('#add-user-name', 'Bot'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  for (const el of await p.$$('.player-ready.local')) { await el.evaluate(e => e.click()); await p.waitForTimeout(300); }
  await p.waitForFunction(() => { try { return !!angular.element(document.body).injector().get('GameRepository').game; } catch (e) { return false; } }, null, { timeout: 15000 });
  await p.waitForTimeout(1000);
  check('touch hint shown', await p.evaluate(() => document.getElementById('game-wrapper').classList.contains('touch-controls')), true);
  // Install a touch helper and a move recorder
  await p.evaluate(() => {
    const g = angular.element(document.body).injector().get('GameRepository').game;
    window.__guy = g.avatars.items.find(a => a.name === 'Guy');
    window.__bot = g.avatars.items.find(a => a.name === 'Bot');
    window.__jumps = 0; window.__guy.input.on('jump', () => window.__jumps++);
    const pts = {};
    window.__touch = (type, id, x) => {
      const target = document.getElementById('overlay') || document.body;
      if (type === 'touchstart') pts[id] = new Touch({ identifier: id, target, clientX: x, clientY: innerHeight / 2 });
      const changed = [pts[id]];
      if (type === 'touchend') delete pts[id];
      const ev = new TouchEvent(type, { cancelable: true, bubbles: true, touches: Object.values(pts), targetTouches: Object.values(pts), changedTouches: changed });
      target.dispatchEvent(ev);
      return { move: window.__guy.input.move, prevented: ev.defaultPrevented };
    };
  });
  const W = dev.viewport.width;
  const T = (type, id, x) => p.evaluate(([t, i, xx]) => window.__touch(t, i, xx), [type, id, x]);
  check('hold left -> left, page does not scroll', await T('touchstart', 1, 40), { move: -1, prevented: true });
  await p.waitForTimeout(200);
  check('add right thumb -> right', await T('touchstart', 2, W - 40), { move: 1, prevented: true });
  check('lift right -> back to left', await T('touchend', 2, W - 40), { move: -1, prevented: true });
  check('lift left -> straight', await T('touchend', 1, 40), { move: false, prevented: true });
  check('hold right', await T('touchstart', 3, W - 40), { move: 1, prevented: true });
  check('slide right finger to the left half', await (async () => { await p.evaluate(([x]) => { const t = new Touch({ identifier: 3, target: document.body, clientX: x, clientY: 100 }); const ev = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [t], changedTouches: [t] }); document.body.dispatchEvent(ev); }, [40]); return p.evaluate(() => window.__guy.input.move); })(), -1);
  await T('touchend', 3, 40);
  check('bot keeps the keyboard', await p.evaluate(() => window.__bot.input.binding), [37, 39]);
  // Jump: both thumbs within the touch window
  await T('touchstart', 4, 40); await T('touchstart', 5, W - 40);
  check('both thumbs together -> jump', await p.evaluate(() => window.__jumps), 1);
  await T('touchend', 4, 40); await T('touchend', 5, W - 40);
  await T('touchstart', 6, 40); await p.waitForTimeout(300); await T('touchstart', 7, W - 40);
  check('rolling thumbs -> no jump', await p.evaluate(() => window.__jumps), 1);
  await T('touchend', 6, 40); await T('touchend', 7, W - 40);
  // A tap on a button is left alone
  check('button tap not blocked', await p.evaluate(() => { const btn = document.querySelector('#sound') || document.querySelector('.btn-toggle'); const t = new Touch({ identifier: 9, target: btn, clientX: 5, clientY: 5 }); const ev = new TouchEvent('touchstart', { cancelable: true, bubbles: true, touches: [t], changedTouches: [t] }); btn.dispatchEvent(ev); const r = { prevented: ev.defaultPrevented, move: window.__guy.input.move }; btn.dispatchEvent(new TouchEvent('touchend', { cancelable: true, bubbles: true, touches: [], changedTouches: [t] })); return r; }), { prevented: false, move: false });
  console.log(fails ? `${fails} FAILED` : 'all passed');
  await b.close();
  process.exit(fails ? 1 : 0);
})();
