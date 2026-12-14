// Checks the 15 power-ups of the default game against the Flash Achtung's own code (curvefever.swf,
// Curve Fever 1 v1.02, decompiled). Where it can, each test runs a small port of the original
// ActionScript next to the real server code and compares the two.
// Usage: node scripts/test-flash-powerups.js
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
const source = files.map(f => readFileSync(join(root, f), 'utf8')).join('\n');

// A fake clock, so power-up timers can be checked to the millisecond
function fakeClock() {
    let now = 0, next = 1;
    const timers = new Map();
    const add = (fn, ms, every) => { const id = next++; timers.set(id, { at: now + ms, fn, every }); return id; };
    return {
        setTimeout: (fn, ms) => add(fn, ms || 0, 0),
        setInterval: (fn, ms) => add(fn, ms, ms),
        clearTimeout: (id) => { timers.delete(id); },
        clearInterval: (id) => { timers.delete(id); },
        tick(ms) {
            const end = now + ms;
            for (;;) {
                let id = null, timer = null;
                for (const [i, t] of timers) { if (t.at <= end && (!timer || t.at < timer.at)) { id = i; timer = t; } }
                if (!timer) { break; }
                now = timer.at;
                if (timer.every) { timer.at += timer.every; } else { timers.delete(id); }
                timer.fn();
            }
            now = end;
        },
        get now() { return now; }
    };
}

function load() {
    const clock = fakeClock();
    const ctx = vm.createContext({
        require: createRequire(join(root, 'bin', 'x.cjs')), console, process,
        setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
        setInterval: clock.setInterval, clearInterval: clock.clearInterval
    });
    vm.runInContext(source, ctx);
    ctx.clock = clock;
    return ctx;
}

// A game on a brand new room (the default Achtung preset), in the middle of a round
function makeGame(players = 3) {
    const ctx = load();
    const game = vm.runInContext(`(function (players) {
        var room = new Room('flash');
        room.controller = { clients: new Collection() };
        for (var i = 0; i < players; i++) { room.addPlayer(new Player({ id: i }, 'P' + i)); }
        var game = new Game(room);
        game.inRound = true;
        game.started = true;
        game.onRoundNew();
        game.world.activate();
        game.bonusManager.world.activate();
        game.mode.onStart();
        game.experiments.onStart();
        return game;
    })`, ctx)(players);
    return { ctx, game, clock: ctx.clock, avatars: game.avatars.items };
}

// Pick a power-up up, the way the game does: drop it on the head and let the bonus manager catch it
function pickUp(env, name, avatar) {
    const bonus = new env.ctx[name](avatar.x, avatar.y);
    env.game.bonusManager.add(bonus);
    env.game.bonusManager.testCatch(avatar);
    return bonus;
}

// --- A port of the Flash curve (class _-6i in the decompiled code): just what the power-ups touch.
// Speed is in px/s and the curve moves speed / fps px a frame; it turns frame / radius radians a frame.
class FlashCurve {
    constructor(fps = 25) { this.fps = fps; this.speed = 90; this.step = 90 / fps; this.radius = 35; this.width = 6; this.hole = 15; this.reversed = false; this.square = 0; this.tunnel = 0; this.mega = 0; }
    setSpeed(s) { this.step = s / this.speed * this.step; this.speed = s; }
    setRadius(r) { this.radius = r; }
    get turnRadius() { return this.step / (this.step / this.radius); }
    get angularSpeed() { return this.step / this.radius * this.fps; }
}
// The 15 power-ups' takeEffect / removeEffect (classes in package _-W), on [picker, ...others]
const flash = {
    BonusSelfFlashFast: { on: ([p]) => { p.setSpeed(p.speed * 2); p.setRadius(p.radius * 1.5); }, off: ([p]) => { p.setSpeed(p.speed / 2); p.setRadius(p.radius / 1.5); } },
    BonusSelfFlashSlow: { on: ([p]) => { p.setSpeed(p.speed / 2); p.setRadius(p.radius / 1.5); }, off: ([p]) => { p.setSpeed(p.speed * 2); p.setRadius(p.radius * 1.5); } },
    BonusSelfFlashThin: { on: ([p]) => { p.width /= 2; }, off: ([p]) => { p.width *= 2; } },
    BonusEnemyFlashSlow: { on: ([, ...o]) => o.forEach(c => c.setSpeed(c.speed / 2)), off: ([, ...o]) => o.forEach(c => c.setSpeed(c.speed * 2)) },
    BonusEnemyFlashThick: { on: ([, ...o]) => o.forEach(c => { c.width *= 2; c.hole *= 2; }), off: ([, ...o]) => o.forEach(c => { c.width /= 2; c.hole /= 2; }) },
    BonusEnemyFlashFast: { on: ([, ...o]) => o.forEach(c => { c.setSpeed(c.speed * 2); c.setRadius(c.radius * 1.5); }), off: ([, ...o]) => o.forEach(c => { c.setSpeed(c.speed / 2); c.setRadius(c.radius / 1.5); }) }
};
// Power-up table from the Flash power-up manager (class _-25), in its order
const flashTable = [
    ['BonusSelfFlashFast', 70, 3], ['BonusSelfFlashSlow', 70, 10], ['BonusSelfFlashThin', 70, 15], ['BonusSelfFlashGhost', 70, 5],
    ['BonusSelfFlashTunnel', 70, 15], ['BonusEnemyFlashSlow', 70, 5], ['BonusEnemyFlashThick', 50, 7.5], ['BonusEnemyFlashReverse', 80, 5],
    ['BonusGameFlashBorderless', 70, 10], ['BonusGameFlashClear', 80, 0], ['BonusSelfFlashSquare', 70, 15], ['BonusEnemyFlashSquare', 70, 7.5],
    ['BonusEnemyFlashFast', 70, 3], ['BonusSelfFlashRandom', 80, 0], ['BonusGameFlashMore', 80, 5]
];

const px = (value) => value * 16 / 90;
const toPx = (units) => units * 90 / 16;
const close = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected} ± ${tolerance}`);
// Our curve, in Flash terms
const speedPx = (a) => toPx(a.velocity);
const turnRadiusPx = (a) => toPx(a.velocity / (a.angularVelocityBase * 1000));
const widthPx = (a) => toPx(a.radius * 2);
const holePx = (a) => { const p = a.printing; a.printing = false; const d = a.printManager.getRandomDistance() - a.radius * 2; a.printing = p; return toPx(d); };
const same = (ours, theirs, label) => {
    close(speedPx(ours), theirs.speed, 1e-9, label + ' speed');
    close(turnRadiusPx(ours), theirs.radius, 1e-9, label + ' turning radius');
    close(widthPx(ours), theirs.width, 1e-9, label + ' width');
};

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('the table: same 15 power-ups, spawn chances and durations as the Flash power-up manager', () => {
    const { ctx } = makeGame();
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.Achtung.powerUps.map(p => [p.bonus, p.chance, p.duration]))), flashTable);
    for (const [name, chance, duration] of flashTable) {
        assert.equal(ctx[name].prototype.chance, chance, name + ' chance');
        assert.equal(ctx[name].prototype.duration, duration * 1000, name + ' duration');
        close(toPx(ctx[name].prototype.radius), 20, 1e-9, name + ' radius');
    }
});

test('the default room has all 15 on, and spawns them the Flash way', () => {
    const { game } = makeGame();
    assert.equal(game.bonusManager.flashTypes.length, 15);
    assert.equal(game.bonusManager.bonusTypes.length, 0, 'no Curvytron power-ups');
});

test('spawning: each power-up on its own, 1 in (chance x 25) a frame; four times that under More', () => {
    const { game } = makeGame();
    const frames = 25 * 3600 * 4; // four hours of play
    const counts = {};
    for (let f = 0; f < frames; f++) {
        for (const type of game.bonusManager.getFlashSpawns(Math.random)) { counts[type.name] = (counts[type.name] || 0) + 1; }
    }
    for (const [name, chance] of flashTable) {
        const expected = frames / 25 / chance;
        close(counts[name], expected, 4 * Math.sqrt(expected), name + ' spawns in 4 hours');
    }
    // Overall: one power-up every ~4.7 s
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    close(frames / 25 / total, 1 / flashTable.reduce((s, [, c]) => s + 1 / c, 0), 0.35, 'seconds between power-ups (4 sigma)');
    // More: the exact per-frame probability is multiplied by 4
    game.bonusManager.setMorePowerUps(true);
    const probe = (value) => game.bonusManager.getFlashSpawns(() => value).length;
    assert.equal(probe(4 / 80 / 25 - 1e-9), 15, 'under More, a roll below 4/(80x25) spawns all 15');
    assert.equal(probe(4 / 80 / 25 + 1e-9), 11, 'just above it, only the chance 70 and 50 ones');
    assert.equal(probe(4 / 70 / 25 + 1e-9), 1, 'above 4/(70x25), only Thick (chance 50)');
    assert.equal(probe(4 / 50 / 25 + 1e-9), 0);
    game.bonusManager.setMorePowerUps(false);
    assert.equal(probe(1 / 80 / 25 - 1e-9), 15);
    assert.equal(probe(1 / 70 / 25 + 1e-9), 1);
    assert.equal(probe(1 / 50 / 25 + 1e-9), 0);
});

test('spawning: anywhere on the field at least 20 px from the walls, no cap, also on top of lines', () => {
    const { game } = makeGame();
    for (let f = 0; f < 25 * 60 * 25; f++) { game.bonusManager.flashFrame(); } // 25 minutes
    const bonuses = game.bonusManager.bonuses.items;
    assert.ok(bonuses.length > 200, 'no cap: ' + bonuses.length);
    for (const b of bonuses) {
        assert.ok(b.x >= px(20) - 1e-9 && b.x <= game.size - px(20) + 1e-9 && b.y >= px(20) - 1e-9 && b.y <= game.size - px(20) + 1e-9);
    }
});

test('pickup: the head touches it within 20 px + half the line width', () => {
    const env = makeGame();
    const [a] = env.avatars;
    a.setPosition(50, 50);
    const near = new env.ctx.BonusSelfFlashThin(50 + px(20 + 3 - 0.2), 50);
    env.game.bonusManager.add(near);
    env.game.bonusManager.testCatch(a);
    assert.ok(!env.game.bonusManager.bonuses.exists(near), 'caught at 22.8 px');
    const far = new env.ctx.BonusSelfFlashThin(50 + px(20 + 3 + 0.2), 50);
    env.game.bonusManager.add(far);
    env.game.bonusManager.testCatch(a);
    assert.ok(env.game.bonusManager.bonuses.exists(far), 'missed at 23.2 px');
});

test('speed and width power-ups: the same curve as the Flash code, alone and stacked, and back again', () => {
    const combos = [
        ['BonusSelfFlashFast'], ['BonusSelfFlashSlow'], ['BonusSelfFlashThin'], ['BonusEnemyFlashSlow'], ['BonusEnemyFlashThick'], ['BonusEnemyFlashFast'],
        ['BonusSelfFlashFast', 'BonusSelfFlashFast'], ['BonusSelfFlashFast', 'BonusSelfFlashSlow'], ['BonusSelfFlashSlow', 'BonusSelfFlashSlow'],
        ['BonusSelfFlashFast', 'BonusEnemyFlashSlow'], ['BonusEnemyFlashSlow', 'BonusEnemyFlashSlow'], ['BonusEnemyFlashThick', 'BonusSelfFlashThin'],
        ['BonusEnemyFlashFast', 'BonusEnemyFlashSlow', 'BonusSelfFlashSlow']
    ];
    for (const combo of combos) {
        // Player 0 picks up the self ones, player 1 the enemy ones (so player 0 is hit by them)
        const env = makeGame(3);
        const ours = env.avatars;
        const theirs = [new FlashCurve(), new FlashCurve(), new FlashCurve()];
        const picked = [];
        for (const name of combo) {
            const by = name.includes('Enemy') ? 1 : 0;
            picked.push([pickUp(env, name, ours[by]), name, by]);
            const order = by === 0 ? theirs : [theirs[1], theirs[0], theirs[2]];
            flash[name].on(order);
            ours.forEach((a, i) => same(a, theirs[i], combo.join('+') + ' on, player ' + i));
        }
        for (const [bonus, name, by] of picked) {
            bonus.off();
            flash[name].off(by === 0 ? theirs : [theirs[1], theirs[0], theirs[2]]);
            ours.forEach((a, i) => same(a, theirs[i], combo.join('+') + ' off, player ' + i));
        }
    }
});

test('Thick: twice the line and twice the hole for the others, like the Flash code', () => {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    pickUp(env, 'BonusEnemyFlashThick', a);
    close(widthPx(b), 12, 1e-9, 'width');
    close(holePx(b), 30, 1e-9, 'hole');
    close(widthPx(a), 6, 1e-9, 'picker width');
});

test('timers: every effect ends exactly when the Flash one does', () => {
    for (const [name, , seconds] of flashTable) {
        if (!seconds) { continue; }
        const env = makeGame(2);
        const [a] = env.avatars;
        const bonus = pickUp(env, name, a);
        const stack = name.includes('Game') ? env.game.bonusStack : (name.includes('Enemy') ? env.avatars[1].bonusStack : a.bonusStack);
        assert.ok(stack.bonuses.exists(bonus), name + ' active');
        env.clock.tick(seconds * 1000 - 1);
        assert.ok(stack.bonuses.exists(bonus), name + ' still on at ' + (seconds * 1000 - 1) + ' ms');
        env.clock.tick(1);
        assert.ok(!stack.bonuses.exists(bonus), name + ' off after ' + seconds + ' s');
    }
});

test('Ghost: no line and no crash into lines for 5 s, but the walls still count', () => {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    b.setPosition(5, 5); b.setVelocity(0);
    a.setPosition(60, 60); a.setAngle(0); a.updateVelocities();
    env.game.onStart();
    pickUp(env, 'BonusSelfFlashGhost', a);
    assert.equal(a.printing, false, 'no line');
    // A wall of line right in front
    for (let y = 40; y < 80; y += 0.5) { env.game.world.addBody(new env.ctx.Body(70, y, 1, { avatar: b, data: b })); }
    for (let t = 0; t < 1000; t += 16) { env.game.update(16); }
    assert.ok(a.alive, 'went through the line');
    env.clock.tick(5000);
    assert.equal(a.printing, true, 'draws again after 5 s');
    env.game.stop();
});

test('Tunnel: the picker goes through the walls, the others do not', () => {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    env.game.onStart();
    pickUp(env, 'BonusSelfFlashTunnel', a);
    a.setPosition(env.game.size - 3, 60); a.setAngle(0); a.updateVelocities();
    b.setPosition(env.game.size - 3, 100); b.setAngle(0); b.updateVelocities();
    for (let t = 0; t < 600; t += 16) { env.game.update(16); }
    assert.ok(a.alive, 'picker alive');
    assert.ok(a.x < 10, 'came out on the left: ' + a.x);
    assert.ok(!b.alive, 'the other one hit the wall');
    env.game.stop();
});

test('Open borders: everyone goes through the walls for 10 s', () => {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    env.game.onStart();
    pickUp(env, 'BonusGameFlashBorderless', a);
    b.setPosition(env.game.size - 3, 100); b.setAngle(0); b.updateVelocities();
    for (let t = 0; t < 600; t += 16) { env.game.update(16); }
    assert.ok(b.alive && b.x < 10, 'the other one wrapped too');
    env.clock.tick(10000);
    assert.equal(env.game.borderless, false, 'walls back after 10 s');
    env.game.stop();
});

test('Reverse: the others\' left and right swap, the picker\'s do not', () => {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    pickUp(env, 'BonusEnemyFlashReverse', a);
    b.steer(-1); a.steer(-1);
    assert.ok(b.angularVelocity > 0, 'left turns right');
    assert.ok(a.angularVelocity < 0, 'picker unchanged');
});

test('Square: 90 degrees per key press, while it lasts', () => {
    for (const [name, picker, hit] of [['BonusSelfFlashSquare', 0, 0], ['BonusEnemyFlashSquare', 0, 1]]) {
        const env = makeGame(2);
        const curve = env.avatars[hit];
        pickUp(env, name, env.avatars[picker]);
        const before = curve.angle;
        curve.steer(1);
        curve.update(16); curve.update(16); curve.update(16);
        close(curve.angle - before, Math.PI / 2, 1e-9, name + ' one press, one right angle');
        env.clock.tick(15000);
        curve.steer(1);
        curve.update(100);
        close(curve.angularVelocity, curve.angularVelocityBase, 1e-12, 'smooth turning again');
        close(turnRadiusPx(curve), 35, 1e-9, 'with the normal turning circle');
    }
});

test('Clear: every line is wiped', () => {
    const env = makeGame(2);
    const [a] = env.avatars;
    env.game.world.addBody(new env.ctx.Body(70, 70, 1, { avatar: a, data: a }));
    let cleared = false;
    env.game.on('clear', () => { cleared = true; });
    pickUp(env, 'BonusGameFlashClear', a);
    assert.ok(cleared);
    assert.equal(env.game.world.getBody(new env.ctx.Body(70, 70, 1)), null);
});

test('Random: gives the picker any of the 15, each about as often', () => {
    const env = makeGame(2);
    const [a] = env.avatars;
    const counts = {};
    for (let i = 0; i < 3000; i++) {
        const bonus = new env.ctx.BonusSelfFlashRandom(a.x, a.y);
        bonus.applyTo(a, env.game);
        counts[bonus.picked.constructor.name] = (counts[bonus.picked.constructor.name] || 0) + 1;
    }
    assert.equal(Object.keys(counts).length, 15, 'all 15, Random itself included');
    for (const n of Object.values(counts)) { close(n, 200, 60, 'share'); }
});

test('More: power-ups come four times as often for 5 s', () => {
    const env = makeGame(2);
    const [a] = env.avatars;
    pickUp(env, 'BonusGameFlashMore', a);
    assert.equal(env.game.bonusManager.morePowerUps, true);
    env.clock.tick(5000);
    assert.equal(env.game.bonusManager.morePowerUps, false);
});

test('a new round starts with every effect gone', () => {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    for (const [name] of flashTable) { if (!name.includes('Clear')) { pickUp(env, name, a); } }
    env.game.onRoundEnd();
    env.game.onRoundNew();
    for (const av of [a, b]) {
        close(speedPx(av), 90, 1e-9, 'speed'); close(turnRadiusPx(av), 35, 1e-9, 'turn'); close(widthPx(av), 6, 1e-9, 'width');
        assert.equal(av.inverse, false, 'inverse'); assert.equal(av.borderless, false, 'tunnel'); assert.equal(av.directionInLoop, true, 'square');
        assert.equal(av.invincible, false, 'ghost');
    }
    assert.equal(env.game.borderless, false, 'open borders');
    assert.equal(env.game.bonusManager.morePowerUps, false, 'more');
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
