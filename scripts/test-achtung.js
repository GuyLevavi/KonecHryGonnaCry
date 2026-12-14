// Checks that the default game is a faithful Achtung, die Kurve (the Flash version), on the real server code.
// The numbers come from the original curvefever.swf (Curve Fever 1 v1.02), see src/shared/model/Achtung.js.
// Usage: node scripts/test-achtung.js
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

// A game on a brand new room (the default Achtung preset), in the middle of a round
const makeGame = vm.runInContext(`(function (players, setup) {
    var room = new Room('achtung');
    room.controller = { clients: new Collection() };
    for (var i = 0; i < players; i++) { room.addPlayer(new Player({ id: i }, 'P' + i)); }
    if (setup) { setup(room); }
    var game = new Game(room);
    game.inRound = true;
    game.started = true;
    game.onRoundNew();
    game.world.activate();
    game.mode.onStart();
    game.experiments.onStart();
    return game;
})`, ctx);

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const px = (value) => value * 16 / 90;
const close = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected} ± ${tolerance}`);

test('a new room is Achtung: Classic, Flash look, its 15 power-ups, no extras', () => {
    const room = new ctx.Room('new');
    assert.equal(room.config.getMatchingNightPreset(), 'achtung');
    assert.equal(room.config.getMode(), 'classic');
    assert.equal(room.config.getLook(), 'flash');
    assert.deepEqual(room.config.getBonuses().map(b => b.name).sort(), ctx.Achtung.powerUps.map(p => p.bonus).sort());
    assert.equal(room.config.getActiveExperiments().length, 0);
    assert.equal(room.config.getHoleSizeFactor(), 1);
    assert.equal(room.config.getMapSizeFactor(), 1);
});

test('curve: 90 px/s, 6 px line, 35 px turning circle', () => {
    const game = makeGame(2);
    const [a] = game.avatars.items;
    close(a.velocity, px(90), 1e-9, 'speed');
    close(a.radius * 2, px(6), 1e-9, 'line width');
    close(a.velocity / (a.angularVelocityBase * 1000), px(35), 1e-9, 'turning radius');

    // Drive a half circle and measure its diameter
    a.setPosition(70, 70); a.setAngle(0); a.updateVelocities();
    a.updateAngularVelocity(1);
    const start = [a.x, a.y];
    const halfTurn = Math.PI / (a.angularVelocityBase);
    for (let t = 0; t < halfTurn; t += 1) { a.update(1); }
    close(Math.hypot(a.x - start[0], a.y - start[1]), px(70), 0.05, 'turning circle diameter');
});

test('field: 760 x 760 px whatever the number of players', () => {
    assert.equal(makeGame(2).size, Math.round(px(760)));
    assert.equal(makeGame(6).size, Math.round(px(760)));
});

test('spawn: anywhere at least 70 px from every wall, any direction', () => {
    const angles = [];
    for (let i = 0; i < 40; i++) {
        const game = makeGame(6);
        for (const av of game.avatars.items) {
            assert.ok(av.x >= px(70) - 1e-6 && av.x <= game.size - px(70) + 1e-6, 'x ' + av.x);
            assert.ok(av.y >= px(70) - 1e-6 && av.y <= game.size - px(70) + 1e-6, 'y ' + av.y);
            angles.push(av.angle);
        }
    }
    const quadrants = new Set(angles.map(a => Math.floor(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (Math.PI / 2))));
    assert.equal(quadrants.size, 4, 'curves can start heading anywhere');
});

test('the line is drawn from the first step of the round', () => {
    const game = makeGame(2);
    game.onStart();
    for (const av of game.avatars.items) { assert.equal(av.printing, true); }
    game.stop();
});

test('holes: none in the first 100 px of line, then 1 in 100 per px (200 px apart on average)', () => {
    const game = makeGame(2);
    const pm = game.avatars.items[0].printManager;
    const avatar = game.avatars.items[0];
    avatar.printing = true;
    let sum = 0, min = Infinity;
    const n = 20000;
    for (let i = 0; i < n; i++) { const d = pm.getRandomDistance(); sum += d; min = Math.min(min, d); }
    assert.ok(min >= px(100) - 1e-9, 'never a hole before 100 px');
    close(sum / n, px(200), px(4), 'average line between holes');
});

test('holes: a 15 px gap in a 6 px line, scaling with the line width', () => {
    const game = makeGame(2);
    const avatar = game.avatars.items[0];
    const pm = avatar.printManager;
    avatar.printing = false;
    // Trail ends are round here, so the head travels the gap plus one line width
    close(pm.getRandomDistance() - avatar.radius * 2, px(15), 1e-9, 'gap at 6 px');
    avatar.setRadius(avatar.radius * 2);
    close(pm.getRandomDistance() - avatar.radius * 2, px(30), 1e-9, 'twice as wide, twice as long');
    avatar.setRadius(avatar.radius / 4);
    close(pm.getRandomDistance() - avatar.radius * 2, px(7.5), 1e-9, 'half as wide, half as long');
});

test('holes: a curve that just started draws an unbroken first 100 px', () => {
    const game = makeGame(2);
    const [a] = game.avatars.items;
    a.setPosition(5, 60); a.setAngle(0); a.updateVelocities();
    a.printManager.start();
    let holes = 0, was = true;
    for (let t = 0; t < 1100; t += 10) { a.update(10); a.printManager.test(); if (was && !a.printing) { holes++; } was = a.printing; }
    // 1.1 s at 90 px/s is 99 px
    assert.equal(holes, 0);
});

test('scoring: every death gives +1 to every curve still alive, right away', () => {
    const game = makeGame(4);
    const [a, b, c, d] = game.avatars.items;
    const sent = [];
    for (const av of game.avatars.items) { av.on('score:round', x => sent.push([x.id, x.roundScore])); }
    game.kill(a, null, game.deaths.count());
    assert.deepEqual([a.roundScore, b.roundScore, c.roundScore, d.roundScore], [0, 1, 1, 1]);
    assert.ok(sent.some(([id, s]) => id === b.id && s === 1), 'survivors are told at once');
    game.kill(b, null, game.deaths.count());
    game.kill(c, null, game.deaths.count());
    assert.deepEqual([a.roundScore, b.roundScore, c.roundScore, d.roundScore], [0, 1, 2, 3]);
    game.resolveScores();
    assert.deepEqual([a.score, b.score, c.score, d.score], [0, 1, 2, 3], 'the winner gets nothing extra');
    assert.equal(game.roundWinner, d);
});

test('goal: 10 points per opponent, and you have to win by 2', () => {
    const game = makeGame(3);
    const [a, b, c] = game.avatars.items;
    const moved = [];
    game.on('max-score', m => moved.push(m));
    assert.equal(game.maxScore, 20);
    a.score = 19; b.score = 18; c.score = 3;
    assert.equal(game.isWon(), null);
    a.score = 20; b.score = 19;
    assert.equal(game.isWon(), null, '20 to 19 is not enough');
    assert.equal(game.maxScore, 21, 'the goal moves up');
    assert.deepEqual(moved, [21], 'and everyone sees it');
    a.score = 21; b.score = 20;
    assert.equal(game.isWon(), null);
    a.score = 23; b.score = 21;
    assert.equal(game.isWon(), a, 'two clear points');
});

test('own line: the head does not crash into the line it just drew', () => {
    const game = makeGame(2);
    const [a, b] = game.avatars.items;
    b.setPosition(10, 10); b.setVelocity(0);
    a.setPosition(60, 60); a.setAngle(0); a.updateVelocities();
    game.onStart();
    for (let t = 0; t < 3000; t += 16) { game.update(16); }
    assert.ok(a.alive, 'driving straight on its own line');
    game.stop();
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
