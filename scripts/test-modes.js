// Rule checks for the game modes and Extended Arcade bonuses, run on the real server code.
// Usage: node scripts/test-modes.js
import { readFileSync, globSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['src/server/dependencies.js'];
for (const pattern of ['src/shared/**/*.js', 'src/server/*/**/*.js']) {
    for (const f of globSync(pattern, { cwd: root }).sort()) {
        if (!files.includes(f)) { files.push(f); }
    }
}
const ctx = vm.createContext({ require: createRequire(join(root, 'bin', 'x.cjs')), console, setTimeout, clearTimeout, setInterval, clearInterval, process });
vm.runInContext(files.map(f => readFileSync(join(root, f), 'utf8')).join('\n'), ctx);
// New rooms start on the "LAN night" preset: the rule tests start from a blank config instead
vm.runInContext(`function resetConfig(config) {
    config.experiments = config.getDefaultExperiments();
    config.setArcade(false);
    config.setOg(false);
    for (var bonus in config.bonuses) { config.bonuses[bonus] = true; }
}`, ctx);

// Returns a game in the middle of a round, with nothing moving until we say so
const makeGame = vm.runInContext(`(function (mode, players, options) {
    options = options || {};
    var room = new Room('test');
    room.controller = { clients: new Collection() };
    resetConfig(room.config);
    room.config.setMode(mode);
    room.config.setArcade(!!options.arcade);
    if (typeof(options.mapSize) === 'number') { room.config.setVariable('mapSize', options.mapSize); }
    if (typeof(options.holeSize) === 'number') { room.config.setVariable('holeSize', options.holeSize); }
    for (var rule in (options.rules || {})) { room.config.setVariable(rule, options.rules[rule] ? 1 : 0); }
    for (var i = 0; i < players; i++) { room.addPlayer(new Player({ id: i }, 'P' + i)); }
    var game = new Game(room);
    game.inRound = true;
    game.started = true;
    game.onRoundNew();
    game.world.activate();
    game.mode.onStart();
    return game;
})`, ctx);

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const events = (game, name) => { const list = []; game.on(name, d => list.push(d)); return list; };
const place = (avatar, x, y, angle) => { avatar.setPosition(x, y); avatar.setAngle(angle); };

test('map size setting scales the map, and modes add their own factor', () => {
    const base = makeGame('classic', 6).size;
    assert.equal(base, Math.round(113.137 * 1.2), 'default map is x1.2');
    assert.equal(makeGame('classic', 6, { mapSize: 0 }).size, 113);
    assert.equal(makeGame('classic', 6, { mapSize: 1 }).size, 339);
    assert.equal(makeGame('classic', 6, { mapSize: -1 }).size, 57);
    assert.equal(makeGame('royale', 6).size, Math.round(113.137 * 1.2 * 1.6));
});

test('arcade bonuses only spawn with Extended Arcade on', () => {
    const names = g => g.room.config.getBonuses().map(b => b.name);
    assert.ok(!names(makeGame('classic', 2)).includes('BonusSelfBomb'));
    assert.ok(names(makeGame('classic', 2, { arcade: true })).includes('BonusSelfBomb'));
    assert.ok(!names(makeGame('royale', 2, { arcade: true })).includes('BonusGameBorderless'));
    assert.ok(!names(makeGame('royale', 2, { arcade: true })).includes('BonusGameClosingWalls'));
});

test('royale: zone starts, kills after the grace time outside, one round ends the game', () => {
    const game = makeGame('royale', 3);
    assert.ok(game.zone, 'zone exists after start');
    const [a, b, c] = game.avatars.items;
    game.zone.segments[0][2] = 10; game.zone.compute();
    place(a, game.zone.x, game.zone.y, 0);
    place(b, 1, 1, 0); b.velocity = 0; b.updateVelocities();
    place(c, game.zone.x + 3, game.zone.y + 3, 1); c.velocity = 0; c.updateVelocities();
    a.velocity = 0; a.updateVelocities();
    for (let t = 0; t < 1900; t += 100) { game.update(100); }
    assert.ok(b.alive, 'still alive inside the grace time');
    for (let t = 0; t < 300; t += 100) { game.update(100); }
    assert.ok(!b.alive, 'storm killed the curve outside');
    assert.ok(a.alive && c.alive);
    game.mode.onStop();
    assert.notEqual(game.mode.isWon(), null, 'royale ends after one round');
});

test('royale zone plan shrinks every phase and ends at zero', () => {
    const zone = vm.runInContext('Zone.createRoyale(200)', ctx);
    for (let i = 1; i < zone.segments.length; i++) { assert.ok(zone.segments[i][2] < zone.segments[i - 1][2]); }
    zone.update(10 * 60 * 1000);
    assert.equal(zone.radius, 0);
    assert.equal(zone.done, false);
});

const V1_POTATO = { potatoHunt: false, potatoBlast: false };
const V1_SWAP = { swapPreview: false, swapSpeedUp: false };
const V1_ROYALE = { royaleFastStorm: false, royaleLoot: false, royaleRedeploy: false };

test('hot potato (v1 rules): appears after 1.5s, passes on contact, explodes the carrier', () => {
    const game = makeGame('potato', 3, { rules: V1_POTATO });
    const [a, b, c] = game.avatars.items;
    game.avatars.items.forEach(av => { av.velocity = 0; av.updateVelocities(); });
    place(a, 20, 20, 0); place(b, 60, 60, 0); place(c, 20, 60, 0);
    game.update(1400);
    assert.equal(game.mode.holder, null);
    game.update(200);
    assert.ok(game.mode.holder, 'someone holds the potato');
    const holder = game.mode.holder;
    assert.equal(holder.potatoBoost, game.mode.boost, 'carrier is boosted');
    const other = game.avatars.items.find(av => av !== holder);
    place(other, holder.x + 2, holder.y, 0);
    game.update(1000);
    place(other, holder.x + 2, holder.y, 0);
    game.update(16);
    assert.equal(game.mode.holder, other, 'passed on contact');
    assert.equal(holder.potatoBoost, 0);
    const blasts = events(game, 'blast');
    let elapsed = 0;
    const fuse = game.mode.fuse;
    while (other.alive && elapsed < fuse + 100) {
        place(other, game.size / 2, game.size / 2, 0);
        game.update(16);
        elapsed += 16;
    }
    assert.ok(!other.alive, 'carrier exploded');
    assert.ok(elapsed >= fuse - 16, 'not before the fuse ran out');
    assert.equal(blasts.length, 1);
});

// Potato game with a holder already chosen, nothing moving
const potatoGame = (players, rules) => {
    const game = makeGame('potato', players, { rules });
    game.avatars.items.forEach(av => { av.velocity = 0; av.updateVelocities(); });
    game.avatars.items.forEach((av, i) => place(av, 15 + i * 30, 15, 0));
    game.update(1600);
    return game;
};

test('hot potato: the bomb hunts the nearest rival and shows the target', () => {
    const game = potatoGame(3);
    const [a, b, c] = game.avatars.items;
    const modes = events(game, 'mode');
    game.mode.setHolder(null); game.mode.give(a, 9000, true);
    place(a, 50, 50, Math.PI / 2); place(b, 80, 50, 0); place(c, 50, 100, 0);
    game.update(16);
    assert.equal(game.mode.target, b, 'nearest rival is the target');
    assert.ok(a.angle < Math.PI / 2, 'carrier turned towards the target');
    assert.equal(modes.at(-1).target, b.id, 'clients are told who is hunted');
    const off = potatoGame(3, { potatoHunt: false });
    const h = off.mode.holder;
    place(h, 50, 50, 1);
    off.update(16);
    assert.equal(h.angle, 1, 'no pull with the rule off');
});

test('hot potato: each blast shortens the next fuse, down to the minimum', () => {
    const game = potatoGame(8);
    const first = game.mode.fuseMax;
    assert.equal(first, game.mode.huntFuseStart);
    game.mode.blasts = 2;
    assert.equal(game.mode.getNewFuse(), first - 2 * game.mode.huntFuseStep);
    game.mode.blasts = 20;
    assert.equal(game.mode.getNewFuse(), game.mode.huntFuseMin);
    assert.equal(potatoGame(3, { potatoHunt: false }).mode.fuseMax, game.mode.fuseTime);
});

test('hot potato: the blast kills bystanders, credited to the carrier', () => {
    const game = potatoGame(3);
    const [a, b, c] = game.avatars.items;
    const deaths = []; game.avatars.items.forEach(av => av.on('die', d => deaths.push([av, d])));
    game.mode.setHolder(null); game.mode.give(a, 100, true); game.mode.cooldown = 1e9;
    place(a, 50, 50, 0); place(b, 58, 50, 0); place(c, 90, 90, 0);
    game.update(120);
    assert.ok(!a.alive && !b.alive && c.alive);
    const blast = deaths.find(([av]) => av === b)[1];
    assert.equal(blast.reason, 'blast');
    assert.equal(blast.killer, a);
    const off = potatoGame(3, { potatoBlast: false });
    const [x, y] = off.avatars.items;
    off.mode.setHolder(null); off.mode.give(x, 100, true); off.mode.cooldown = 1e9;
    place(x, 50, 50, 0); place(y, 58, 50, 0);
    off.update(120);
    assert.ok(!x.alive && y.alive, 'only the carrier dies with the rule off');
});

test('hot potato: no tag-back for 2s', () => {
    const game = potatoGame(2);
    const [a, b] = game.avatars.items;
    game.mode.setHolder(null); game.mode.give(a, 8000, true); game.mode.cooldown = 0;
    place(a, 50, 50, 0); place(b, 54, 50, 0);
    game.update(16);
    assert.equal(game.mode.holder, b, 'passed');
    game.update(1100);
    place(a, 50, 50, 0); place(b, 54, 50, 0);
    game.update(16);
    assert.equal(game.mode.holder, b, 'cannot pass straight back');
    game.update(1000);
    place(a, 50, 50, 0); place(b, 54, 50, 0);
    game.update(16);
    assert.equal(game.mode.holder, a, 'can pass back after the immunity');
});

test('black hole pulls curves and swallows them', () => {
    const game = makeGame('blackhole', 2);
    const [a, b] = game.avatars.items;
    place(a, game.size / 2 + 20, game.size / 2, Math.PI / 2);
    place(b, 5, 5, 0); b.velocity = 0; b.updateVelocities();
    const before = a.angle;
    game.update(16);
    assert.ok(a.angle > before, 'heading bent towards the hole');
    place(a, game.size / 2 + 1, game.size / 2, 0);
    game.update(16);
    assert.ok(!a.alive, 'swallowed');
});

test('body swap: warns, then moves every living curve to the place of another one', () => {
    const game = makeGame('swap', 3, { rules: V1_SWAP });
    const modes = events(game, 'mode');
    game.avatars.items.forEach((av, i) => { place(av, 20 + i * 20, 50, i); av.velocity = 0; av.updateVelocities(); });
    const before = game.avatars.items.map(av => [av.x, av.y]);
    game.update(game.mode.timer - 1000);
    assert.equal(modes.at(-1).type, 'swap');
    assert.ok(modes.at(-1).delay > 0, 'warning first');
    game.update(1100);
    const after = game.avatars.items.map(av => [av.x, av.y]);
    after.forEach((pos, i) => assert.notDeepEqual(pos, before[i], 'moved'));
    assert.deepEqual(after.map(p => p.join()).sort(), before.map(p => p.join()).sort(), 'same set of places');
    assert.ok(game.avatars.items.every(av => av.alive), 'grace time protects the swap');
});

test('body swap: the warning shows the plan, and the swap follows it', () => {
    const game = makeGame('swap', 4);
    const modes = events(game, 'mode');
    game.avatars.items.forEach((av, i) => { place(av, 20 + i * 20, 50, i); av.velocity = 0; av.updateVelocities(); });
    const before = new Map(game.avatars.items.map(av => [av.id, [av.x, av.y]]));
    game.update(game.mode.timer - 2900);
    const warning = modes.at(-1);
    assert.ok(warning.delay > 2000 && warning.plan.length === 4, '3s warning with a plan');
    game.update(3000);
    for (const [who, body] of warning.plan) {
        assert.deepEqual([game.avatars.getById(who).x, game.avatars.getById(who).y], before.get(body));
    }
});

test('body swap: a crash right after a swap is credited to the body\'s last owner', () => {
    const game = makeGame('swap', 2);
    const [a, b] = game.avatars.items;
    const deaths = []; a.on('die', d => deaths.push(d));
    game.avatars.items.forEach((av, i) => { place(av, 30 + i * 30, 50, 0); av.velocity = 0; av.updateVelocities(); });
    game.update(game.mode.timer + 10);
    game.update(500);
    for (let i = 0; i < 10; i++) { game.world.addBody(new ctx.AvatarBody(a.x - 1 + i * 0.3, a.y, b)); }
    game.update(16);
    assert.ok(!a.alive);
    assert.equal(deaths[0].reason, 'setup');
    assert.equal(deaths[0].killer, b);
});

test('body swap: swaps speed up, down to every 5s', () => {
    const game = makeGame('swap', 2);
    assert.equal(game.mode.getInterval(), 12000);
    game.mode.count = 3;
    assert.equal(game.mode.getInterval(), 7500);
    game.mode.count = 50;
    assert.equal(game.mode.getInterval(), 5000);
    const off = makeGame('swap', 2, { rules: { swapSpeedUp: false } });
    off.mode.count = 50;
    assert.ok(off.mode.getInterval() >= 9000);
});

test('royale: fast storm starts closing after 10s and lasts about 2 minutes', () => {
    const fast = makeGame('royale', 4).zone;
    assert.equal(fast.segments[0][6], 10000);
    const total = fast.segments.reduce((t, s) => t + s[6] + s[7], 0);
    assert.ok(total > 100000 && total < 130000, 'total ' + total);
    assert.equal(makeGame('royale', 4, { rules: V1_ROYALE }).zone.segments[0][6], 13000);
});

test('royale: loot only drops inside the next zone', () => {
    const game = makeGame('royale', 4);
    const zone = game.zone;
    for (let i = 0; i < 30; i++) {
        const [x, y] = game.bonusManager.getRandomPosition(ctx.BaseBonus.prototype.radius, game.bonusManager.bonusPopingMargin);
        assert.ok(Math.hypot(x - zone.nextX, y - zone.nextY) <= Math.max(zone.nextRadius, 8) + 0.01, 'inside the next zone');
    }
});

test('royale: an early death redeploys once on the zone edge, and holds the round', () => {
    const game = makeGame('royale', 2);
    const [a, b] = game.avatars.items;
    const modes = events(game, 'mode');
    game.avatars.items.forEach(av => { av.velocity = 0; av.updateVelocities(); });
    place(a, game.zone.x, game.zone.y, 0); place(b, game.zone.x + 20, game.zone.y, 0);
    game.kill(b, null, 0);
    game.checkRoundEnd();
    assert.ok(game.inRound, 'round held while b is on the way back');
    game.update(4100);
    assert.ok(b.alive, 'back');
    assert.equal(modes.filter(m => m.type === 'redeploy').length, 2, 'announced, then placed');
    const d = Math.hypot(b.x - game.zone.x, b.y - game.zone.y);
    assert.ok(d > game.zone.radius * 0.6 && d < game.zone.radius, 'on the zone edge');
    game.update(2100);
    assert.ok(b.printManager.active, 'prints again after the ghost time');
    game.kill(b, null, 0);
    game.update(5000);
    assert.ok(!b.alive, 'only once');
    const late = makeGame('royale', 3);
    late.update(31000);
    late.kill(late.avatars.items[0], null, 0);
    late.update(5000);
    assert.ok(!late.avatars.items[0].alive, 'not after 30s');
});

test('bomb clears trails around the catcher', () => {
    const game = makeGame('classic', 2, { arcade: true });
    const [a] = game.avatars.items;
    for (let i = 0; i < 20; i++) { game.world.addBody(new ctx.AvatarBody(30 + i * 0.5, 30, a)); }
    const bomb = new ctx.BonusSelfBomb(0, 0);
    place(a, 34, 31, 0);
    bomb.applyTo(a, game);
    assert.equal(game.world.getBody(new ctx.Body(32, 30, 0.5)), null, 'trail removed');
    assert.ok(game.world.getBody(new ctx.Body(50, 30, 0.5)) === null);
});

test('hide and drunk apply to opponents and wear off', async () => {
    const game = makeGame('classic', 2, { arcade: true });
    const [a, b] = game.avatars.items;
    for (const Bonus of [ctx.BonusEnemyHide, ctx.BonusEnemyDrunk]) {
        const bonus = new Bonus(0, 0);
        bonus.id = Bonus.name;
        bonus.duration = 20;
        bonus.applyTo(a, game);
    }
    assert.equal(b.hidden, true); assert.equal(b.drunk, 1);
    assert.equal(a.hidden, false); assert.equal(a.drunk, 0);
    await new Promise(r => setTimeout(r, 60));
    assert.equal(b.hidden, false); assert.equal(b.drunk, 0);
});

test('drunk steering reacts late, sober steering right away', () => {
    const game = makeGame('classic', 2, { arcade: true });
    const [a, b] = game.avatars.items;
    place(a, 30, 30, 0); place(b, 60, 60, 0);
    a.steer(1);
    assert.ok(a.angularVelocity > 0, 'sober: turns at once');
    a.steer(0);
    const drunk = new ctx.BonusEnemyDrunk(0, 0);
    drunk.id = 'drunk'; drunk.duration = 100000;
    drunk.applyTo(b, game);
    assert.equal(a.drunk, 1);
    a.steer(1);
    assert.equal(a.angularVelocity, 0, 'drunk: not yet');
    a.update(a.drunkDelay / 2);
    assert.equal(a.angularVelocity, 0, 'drunk: still not yet');
    a.update(a.drunkDelay / 2 + 1);
    assert.ok(a.angularVelocity > 0, 'drunk: turns after the delay');
    clearTimeout(drunk.timeout);
});

test('cheese punches holes in opponents\' trails only', async () => {
    const game = makeGame('classic', 3, { arcade: true });
    const [a, b, c] = game.avatars.items;
    const count = av => { let n = 0; const seen = new Set(); for (const island of game.world.islands.items) { for (const body of island.bodies.items) { if (body.data === av && !seen.has(body.id)) { seen.add(body.id); n++; } } } return n; };
    for (let i = 0; i < 200; i++) {
        game.world.addBody(new ctx.AvatarBody(5 + i * 0.5, 10, b));
        game.world.addBody(new ctx.AvatarBody(5 + i * 0.5, 60, c));
        game.world.addBody(new ctx.AvatarBody(5 + i * 0.5, 90, a));
    }
    const blasts = events(game, 'blast');
    const before = [count(a), count(b), count(c)];
    new ctx.BonusEnemyCheese(0, 0).applyTo(a, game);
    await new Promise(r => setTimeout(r, 1000));
    assert.ok(blasts.length >= 8, 'at least 8 holes, got ' + blasts.length);
    assert.equal(count(a), before[0], 'own trail untouched');
    assert.ok(count(b) < before[1] && count(c) < before[2], 'opponent trails holed');
    assert.ok(blasts.every(([, y, r]) => y !== 90 && r >= 2), 'holes are on opponent trails and wide enough');
});

test('hole size: smaller by default, adjustable, can be turned off', () => {
    const holes = (holeSize) => {
        const game = makeGame('classic', 2, typeof(holeSize) === 'number' ? { holeSize } : {});
        const pm = game.avatars.items[0].printManager;
        return pm.holeFactor;
    };
    assert.equal(holes(), 0.7);
    assert.ok(holes(1) > 1.5);
    assert.ok(holes(-0.5) < 0.7 && holes(-0.5) > 0);
    assert.equal(holes(-1), 0);
    const game = makeGame('classic', 2, { holeSize: -1 });
    const [a] = game.avatars.items;
    place(a, 30, 30, 0);
    a.printManager.start();
    let gaps = 0;
    for (let i = 0; i < 2000; i++) { a.setPosition(a.x + 0.3, 30); if (a.x > 100) { a.setPosition(10, 30); a.printManager.lastX = 10; } a.printManager.test(); if (!a.printing) { gaps++; } }
    assert.equal(gaps, 0, 'no holes at all');
});

test('colors: named palette only, no duplicates, new players get the most different free color', () => {
    const room = vm.runInContext(`(function () { var room = new Room('colors'); room.controller = { clients: new Collection() }; return room; })()`, ctx);
    assert.equal(ctx.Palette.colors.length, 17);
    assert.deepEqual([...ctx.Palette.colors.slice(0, 6).map(c => c.name)], ['Fred', 'Greenlee', 'Pinkney', 'Bluebell', 'Willem', 'Greydon']);
    assert.equal(new Set(ctx.Palette.colors.map(c => c.color)).size, 17, 'all colors differ');
    assert.equal(new Set(ctx.Palette.colors.map(c => c.name)).size, 17, 'all names differ');
    const p = new ctx.Player({ id: 0 }, 'X', '#123456');
    assert.ok(ctx.Palette.has(p.color), 'unknown hex replaced by a palette color');
    assert.equal(p.setColor('#abcdef'), false);
    assert.equal(p.setColor('#FF2800'), true);
    assert.equal(p.color, '#ff2800');
    assert.equal(p.getColorName(), 'Fred');
    const used = [];
    for (let i = 0; i < 17; i++) { used.push(ctx.Palette.getFree(used)); }
    assert.equal(new Set(used).size, 17, 'every new player gets a different color');
    assert.equal(used[0], '#ff2800');
    assert.equal(ctx.Palette.closest('#fe0000'), '#ff2800');
    room.addPlayer(new ctx.Player({ id: 1 }, 'A', '#ff2800'));
    assert.equal(room.isColorAvailable('#FF2800'), false);
    assert.equal(room.isColorAvailable('#00cb00'), true);
});

test('closing walls makes a temporary zone, bubbles pop more bonuses', () => {
    const game = makeGame('classic', 2, { arcade: true });
    new ctx.BonusGameClosingWalls(0, 0).applyTo(game.avatars.items[0], game);
    assert.ok(game.zone && game.zone.vanish);
    game.update(20000);
    assert.equal(game.zone, null, 'walls open again');
    const before = game.bonusManager.bonuses.count();
    new ctx.BonusGameBubbles(0, 0).applyTo(game.avatars.items[0], game);
    assert.ok(game.bonusManager.bonuses.count() > before);
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
