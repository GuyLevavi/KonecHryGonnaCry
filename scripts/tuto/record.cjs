// Records real Flash-mode gameplay for the homepage tutorial clips.
// Player A (arrows) is scripted; player B (A/D keys) zigzags to stay alive.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.OUT || '/tmp/rec';
fs.mkdirSync(OUT, { recursive: true });
const plan = (process.argv[2] || 'turn,bonus,turn,bonus,turn,bonus').split(',');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1150, height: 820 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => { const u = r.request().url(); (u.startsWith('http://localhost') || u.startsWith('ws://localhost')) ? r.continue() : r.abort(); });
  await page.goto('http://localhost:8020/');
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('.profile-tuto').forEach(e => e.remove()));
  await page.fill('input[ng-model="roomName"]', 'rec' + Date.now() % 10000);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  await page.getByPlaceholder('Choose a name').fill('Fred', { timeout: 5000 });
  await page.getByText("I'm done", { exact: false }).evaluate(e => e.click());
  await page.waitForTimeout(800);
  await page.fill('#add-user-name', 'Greenlee');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  // Give B its own keys
  const rows = await page.$$('.room-players tbody tr');
  const ctl = await rows[1].$$('.control');
  await ctl[0].evaluate(e => e.click()); await page.waitForTimeout(200); await page.keyboard.press('KeyA'); await page.waitForTimeout(200);
  await ctl[1].evaluate(e => e.click()); await page.waitForTimeout(200); await page.keyboard.press('KeyD'); await page.waitForTimeout(200);
  const pick = async (row, name) => {
    const btn = (await page.$$('.room-players .color-current'))[row];
    await btn.click(); await page.waitForTimeout(200);
    await page.click(`.room-players .color-grid .swatch[title="${name}"]`); await page.waitForTimeout(300);
  };
  await pick(0, 'Willem'); await pick(1, 'Greenlee'); await pick(0, 'Fred');
  for (const el of await page.$$('.player-ready.local')) { await el.evaluate(e => e.click()); await page.waitForTimeout(300); }
  await page.waitForFunction(() => { try { return !!angular.element(document.body).injector().get('GameRepository').game; } catch (e) { return false; } }, null, { timeout: 15000 });
  await page.evaluate(() => { window.__g = angular.element(document.body).injector().get('GameRepository').game; });

  const held = {};
  const hold = async (key, on) => { if (!!held[key] === on) return; held[key] = on; on ? await page.keyboard.down(key) : await page.keyboard.up(key); };
  const steer = async (l, r, dir) => { await hold(l, dir < 0); await hold(r, dir > 0); };
  const state = () => page.evaluate(() => {
    const g = window.__g, rect = document.getElementById('game').getBoundingClientRect();
    return {
      size: g.size, rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
      av: ['Fred', 'Greenlee'].map(n => g.avatars.items.find(a => a.name === n)).map(a => ({ x: a.x, y: a.y, alive: a.alive })),
      bonus: g.bonusManager.bonuses.items.filter(b => /BonusSelfFlash(Fast|Thin|Slow)/.test(b.type)).map(b => ({ x: b.x, y: b.y, type: b.type })),
    };
  });
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  let round = 0;
  for (const kind of plan) {
    // wait for both curves to move
    let s = await state(), prev = s, moving = 0;
    const t0wait = Date.now();
    while (Date.now() - t0wait < 20000) {
      await page.waitForTimeout(60); prev = s; s = await state();
      if (s.av.every(a => a.alive) && Math.hypot(s.av[0].x - prev.av[0].x, s.av[0].y - prev.av[0].y) > 0.2) { moving = (moving || 0) + 1; if (moving >= 3) break; } else moving = 0;
    }
    round++;
    const dir = `${OUT}/r${round}-${kind}`; fs.mkdirSync(dir, { recursive: true });
    const log = [];
    const start = Date.now();
    let headA = Math.atan2(s.av[0].y - prev.av[0].y, s.av[0].x - prev.av[0].x);
    let headB = Math.atan2(s.av[1].y - prev.av[1].y, s.av[1].x - prev.av[1].x);
    let deadAt = null, pickedAt = null, target = null, k = 0;
    while (true) {
      const t = Date.now() - start;
      prev = s; s = await state();
      const A = s.av[0], B = s.av[1];
      if (A.x !== prev.av[0].x || A.y !== prev.av[0].y) headA = Math.atan2(A.y - prev.av[0].y, A.x - prev.av[0].x);
      if (B.x !== prev.av[1].x || B.y !== prev.av[1].y) headB = Math.atan2(B.y - prev.av[1].y, B.x - prev.av[1].x);
      // B: zigzag, turn away from walls
      const m = s.size * 0.25;
      let bd = Math.floor(t / 700) % 2 ? 1 : -1;
      if (B.x < m || B.y < m || B.x > s.size - m || B.y > s.size - m) {
        const toC = Math.atan2(s.size / 2 - B.y, s.size / 2 - B.x);
        bd = wrap(toC - headB) > 0 ? 1 : -1;
      }
      await steer('KeyA', 'KeyD', B.alive ? bd : 0);
      let ad = 0, phase = '';
      if (kind === 'turn') {
        // straight, S-curve, then a tight loop into its own line
        if (t < 900) phase = 'straight';
        else if (t < 1600) { phase = 's'; ad = -1; }
        else if (t < 2700) { phase = 's'; ad = 1; }
        else if (t < 3400) { phase = 's'; ad = -1; }
        else if (t < 3900) phase = 'pre';
        else { phase = 'loop'; ad = -1; }
      } else {
        if (!target && s.bonus.length) {
          target = s.bonus.slice().sort((p, q) => Math.hypot(p.x - A.x, p.y - A.y) - Math.hypot(q.x - A.x, q.y - A.y))[0];
        }
        if (target && !pickedAt && !s.bonus.some(b => b.x === target.x && b.y === target.y)) pickedAt = t;
        if (target && !pickedAt) {
          const want = Math.atan2(target.y - A.y, target.x - A.x), d = wrap(want - headA);
          ad = Math.abs(d) < 0.08 ? 0 : (d > 0 ? 1 : -1); phase = 'chase';
        } else if (!target) {
          const toC = Math.atan2(s.size / 2 - A.y, s.size / 2 - A.x), d = wrap(toC - headA);
          ad = Math.abs(d) < 0.3 ? 0 : (d > 0 ? 1 : -1); phase = 'wait';
        } else phase = 'after';
      }
      await steer('ArrowLeft', 'ArrowRight', A.alive ? ad : 0);
      const file = `${dir}/f${String(k).padStart(4, '0')}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 92, clip: { x: s.rect.x, y: s.rect.y, width: s.rect.w, height: s.rect.h } });
      log.push({ k, t, phase, A, B, target, bonus: s.bonus, size: s.size, w: s.rect.w });
      k++;
      if (!A.alive && deadAt === null) deadAt = t;
      if (deadAt !== null && t - deadAt > 900) break;
      if (pickedAt !== null && t - pickedAt > 1500) break;
      if (pickedAt !== null && !B.alive && t - pickedAt > 1200) break;
      if (!B.alive && deadAt === null && !A.alive) break;
      if (!B.alive && t > 500 && pickedAt === null) { log.push({ note: 'B died' }); break; }
      if (t > 25000) break;
    }
    await steer('ArrowLeft', 'ArrowRight', 0); await steer('KeyA', 'KeyD', 0);
    fs.writeFileSync(`${dir}/log.json`, JSON.stringify(log));
    console.log(kind, 'round', round, 'frames', k, 'deadAt', deadAt, 'pickedAt', pickedAt, 'Balive', s.av[1].alive);
    // let the round end
    const tw = Date.now();
    while (Date.now() - tw < 15000) { const z = await state(); if (z.av.filter(a => a.alive).length < 2) break; await page.waitForTimeout(200); }
  }
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})();
