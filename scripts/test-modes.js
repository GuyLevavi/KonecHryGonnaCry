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

// Returns a game in the middle of a round, with nothing moving until we say so
const makeGame = vm.runInContext(`(function (mode, players, options) {
    options = options || {};
    var room = new Room('test');
    room.controller = { clients: new Collection() };
    room.config.setMode(mode);
    room.config.setArcade(!!options.arcade);
    if (typeof(options.mapSize) === 'number') { room.config.setVariable('mapSize', options.mapSize); }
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
    assert.equal(base, 113);
    assert.equal(makeGame('classic', 6, { mapSize: 1 }).size, 339);
    assert.equal(makeGame('classic', 6, { mapSize: -1 }).size, 57);
    assert.equal(makeGame('royale', 6).size, Math.round(113.137 * 1.6));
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

test('hot potato: appears after 1.5s, passes on contact, explodes the carrier', () => {
    const game = makeGame('potato', 3);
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
    const game = makeGame('swap', 3);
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

test('cheese, hide and drunk apply to opponents and wear off', async () => {
    const game = makeGame('classic', 2, { arcade: true });
    const [a, b] = game.avatars.items;
    for (const Bonus of [ctx.BonusEnemyCheese, ctx.BonusEnemyHide, ctx.BonusEnemyDrunk]) {
        const bonus = new Bonus(0, 0);
        bonus.id = Bonus.name;
        bonus.duration = 20;
        bonus.applyTo(a, game);
    }
    assert.equal(b.cheese, 1); assert.equal(b.hidden, true); assert.equal(b.drunk, 1);
    assert.equal(a.cheese, 0); assert.equal(a.hidden, false);
    await new Promise(r => setTimeout(r, 60));
    assert.equal(b.cheese, 0); assert.equal(b.hidden, false); assert.equal(b.drunk, 0);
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
