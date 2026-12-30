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
    // Holes come at random, and a curve in a hole is not tested at all (like the Flash game):
    // the tests start every line solid, and the hole tests make their own holes
    vm.runInContext(`(function () {
        var onStart = Game.prototype.onStart;
        Game.prototype.onStart = function () {
            onStart.apply(this, arguments);
            this.avatars.items.forEach(function (avatar) { avatar.printManager.distance = 1e9; });
        };
    })()`, ctx);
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
const toUnits = px;
const toPx = (units) => units * 90 / 16;
const close = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected} ± ${tolerance}`);
// Our curve, in Flash terms
const speedPx = (a) => toPx(a.velocity);
const turnRadiusPx = (a) => toPx(a.velocity / (a.angularVelocityBase * 1000));
const widthPx = (a) => toPx(a.radius * 2);
const holePx = (a) => { const p = a.printing; a.printing = false; const d = a.printManager.getRandomDistance(); a.printing = p; return toPx(d); };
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
    const env = makeGame(3);
    const [a, b, c] = env.avatars;
    env.game.onStart();
    c.setPosition(env.game.size / 2, env.game.size / 2); c.setVelocity(0); // keeps the round going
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

test('what the screen is told: Reverse (blue head), Square (square head) and Tunnel (blinking head) on and off', () => {
    for (const [name, property, hit] of [['BonusEnemyFlashReverse', 'inverse', 1], ['BonusSelfFlashSquare', 'square', 0], ['BonusEnemyFlashSquare', 'square', 1], ['BonusSelfFlashTunnel', 'tunnel', 0]]) {
        const env = makeGame(2);
        const curve = env.avatars[hit];
        const sent = [];
        curve.on('property', e => { if (e.property === property) { sent.push(e.value); } });
        const bonus = pickUp(env, name, env.avatars[0]);
        bonus.off();
        assert.deepEqual(sent, [true, false], name + ' sends ' + property + ' on, then off');
    }
});

test('open borders: the screen is told when the walls open and close', () => {
    const env = makeGame(2);
    const sent = [];
    env.game.on('borderless', v => sent.push(v));
    const bonus = pickUp(env, 'BonusGameFlashBorderless', env.avatars[0]);
    bonus.off();
    assert.deepEqual(sent, [true, false]);
});

test('round start: a 20 px lead-in line behind every head (the Flash 12 px is too short to see), solid once the round starts', () => {
    const env = makeGame(4);
    for (const a of env.avatars) {
        assert.ok(a.leadIn, 'lead-in drawn');
        const [x0, y0, x1, y1] = a.leadIn;
        close(toPx(Math.hypot(x1 - x0, y1 - y0)), 20, 1e-9, 'length');
        close(Math.atan2(y1 - y0, x1 - x0), Math.atan2(Math.sin(a.angle), Math.cos(a.angle)), 1e-9, 'behind the head');
        assert.equal(a.x, x1); assert.equal(a.y, y1);
    }
    const [a, b] = env.avatars;
    const [x0, y0] = a.leadIn;
    env.game.onStart();
    assert.ok(env.game.world.getBody(new env.ctx.AvatarBody(x0, y0, b)), 'another curve hits it');
    const deaths = [];
    for (const av of env.avatars) { av.on('die', (e) => deaths.push([av.id, e && e.killer ? e.killer.id : null, toPx(av.x), toPx(av.y)])); }
    for (let t = 0; t < 500; t += 16) { env.game.update(16); }
    assert.ok(env.avatars.every(av => av.alive), 'nobody dies on their own lead-in ' + JSON.stringify(deaths));
    env.game.stop();
});

test('fair spawns: never within 150 px of each other, never heading into each other or across each other\'s path in the first 2 s', () => {
    for (let round = 0; round < 300; round++) {
        const env = makeGame(6);
        const g = env.game;
        const reach = g.avatars.items[0].velocity * 2;
        const items = env.avatars;
        for (let i = 0; i < items.length; i++) {
            for (let j = i + 1; j < items.length; j++) {
                const p = items[i], q = items[j];
                assert.ok(toPx(Math.hypot(p.x - q.x, p.y - q.y)) >= 150 - 1e-6, 'spacing ' + toPx(Math.hypot(p.x - q.x, p.y - q.y)));
                assert.ok(toPx(g.getClosestApproach(p.x, p.y, p.angle, q.x, q.y, q.angle, reach)) >= 40 - 1e-6, 'head-on');
                assert.ok(!g.pathsCross(p.x, p.y, p.angle, q.x, q.y, q.angle, reach), 'paths cross');
                assert.ok(!g.pathHitsLeadIn(p.x, p.y, p.angle, [q.x, q.y, q.angle], reach), 'heads into a lead-in');
                assert.ok(!g.pathHitsLeadIn(q.x, q.y, q.angle, [p.x, p.y, p.angle], reach), 'heads into a lead-in');
            }
            assert.ok(toPx(items[i].x) >= 70 - 1e-6 && toPx(items[i].y) >= 70 - 1e-6 && toPx(g.size - items[i].x) >= 70 - 1e-6 && toPx(g.size - items[i].y) >= 70 - 1e-6, 'walls');
        }
    }
});

test('fair spawns: still random, every direction and all over the field', () => {
    const quadrants = new Set(), cells = new Set();
    for (let round = 0; round < 60; round++) {
        const env = makeGame(4);
        for (const a of env.avatars) {
            quadrants.add(Math.floor((((a.angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2)));
            cells.add(Math.floor(a.x / env.game.size * 3) + ',' + Math.floor(a.y / env.game.size * 3));
        }
    }
    assert.equal(quadrants.size, 4);
    assert.equal(cells.size, 9);
});

test('open walls: the line runs up to the wall and goes on right from the opposite wall, with no hole', () => {
    for (const [angle, label] of [[Math.PI, 'left'], [0, 'right'], [-Math.PI / 2, 'top'], [Math.PI / 2, 'bottom']]) {
        const env = makeGame(2);
        const g = env.game, size = g.size;
        const [a, b] = env.avatars;
        g.onStart();
        g.setBorderless(true);
        b.setPosition(size / 2, size / 2); b.setAngle(angle + Math.PI / 2);
        const start = { 'left': [toUnits(30), size / 3], 'right': [size - toUnits(30), size / 3], 'top': [size / 3, toUnits(30)], 'bottom': [size / 3, size - toUnits(30)] }[label];
        a.setPosition(start[0], start[1]); a.setAngle(angle);
        a.printManager.moveTo(a.x, a.y);
        a.printManager.setPrinting(true);
        a.printManager.distance = toUnits(1000);
        let before = null, wrapped = null, prev = [a.x, a.y], travelled = 0;
        for (let t = 0; t < 1000 && !wrapped; t += 16) {
            g.update(16);
            if (Math.hypot(a.x - prev[0], a.y - prev[1]) > size / 2) { wrapped = [a.x, a.y]; before = prev; } else { travelled += Math.hypot(a.x - prev[0], a.y - prev[1]); }
            prev = [a.x, a.y];
        }
        assert.ok(wrapped, label + ': went through the wall');
        assert.ok(a.alive, label + ': still alive');
        const step = a.velocity * 16 / 1000;
        const toEdge = (x, y) => Math.min(x, y, size - x, size - y);
        assert.ok(toEdge(before[0], before[1]) <= step + 1e-9, label + ': the line reaches the wall (' + toPx(toEdge(before[0], before[1])) + ' px short)');
        assert.ok(toEdge(wrapped[0], wrapped[1]) <= 1e-9, label + ': it goes on right from the opposite wall (' + toPx(toEdge(wrapped[0], wrapped[1])) + ' px in)');
        assert.ok(a.printing, label + ': no hole from going through the wall');
        close(toPx(toUnits(1000) - a.printManager.distance), toPx(travelled + step), toPx(step) + 1e-6, label + ': only the real way travelled counts towards the next hole');
        // the next frames draw solid line from the wall on
        for (let t = 0; t < 300; t += 16) { g.update(16); }
        assert.ok(a.printing, label + ': still drawing');
        const near = new env.ctx.AvatarBody(wrapped[0] + Math.cos(angle) * toUnits(8), wrapped[1] + Math.sin(angle) * toUnits(8), b);
        assert.ok(g.world.getBody(near), label + ': solid line just inside the opposite wall');
        g.stop();
    }
});

test('a curve in a hole is not tested: it flies over lines, and the line after the hole is solid again', () => {
    const env = makeGame(2); const [a, b] = env.avatars; const g = env.game;
    g.onStart();
    b.setPosition(5, 5); b.setVelocity(0);
    a.setPosition(60, 60); a.setAngle(0);
    for (let y = 40; y < 80; y += 0.5) { g.world.addBody(new env.ctx.AvatarBody(62, y, b)); }
    a.printManager.setPrinting(false); a.printManager.distance = 1e9;
    for (let t = 0; t < 400; t += 40) { g.update(40); }
    assert.ok(a.alive, 'crossed the line in its hole');
    // same crossing with the line on: dead
    a.setPosition(70, 60); a.setAngle(Math.PI);
    a.printManager.setPrinting(true); a.printManager.distance = 1e9;
    for (let t = 0; t < 1200 && a.alive; t += 40) { g.update(40); }
    assert.ok(!a.alive, 'dies on the same line when drawing');
    g.stop();
});

test('Ghost: flies out through a closed wall, lives if back in time, dies if still outside when it ends', () => {
    for (const comeBack of [true, false]) {
        const env = makeGame(2); const [a, b] = env.avatars; const g = env.game;
        g.onStart();
        b.setPosition(5, 5); b.setVelocity(0);
        const bonus = pickUp(env, 'BonusSelfFlashGhost', a);
        a.setPosition(g.size - px(10), g.size / 2); a.setAngle(0);
        for (let t = 0; t < 400; t += 40) { g.update(40); }
        assert.ok(a.alive && a.x > g.size, 'outside the field and alive');
        if (comeBack) { a.setAngle(Math.PI); for (let t = 0; t < 800; t += 40) { g.update(40); } assert.ok(a.x < g.size - a.radius, 'back in'); }
        bonus.off();
        g.update(16);
        assert.equal(a.alive, comeBack, comeBack ? 'back inside: lives' : 'still outside when Ghost ends: dies');
        g.stop();
    }
});

test('the round freezes the moment one curve is left: nobody moves and nothing new appears', () => {
    const env = makeGame(2); const [a, b] = env.avatars; const g = env.game;
    g.onStart();
    a.setPosition(30, 30); a.setAngle(0);
    b.setPosition(g.size - 1, 60); b.setAngle(0);
    for (let t = 0; t < 200; t += 40) { g.update(40); }
    assert.ok(!b.alive && !g.inRound, 'round over');
    const x = a.x, count = g.bonusManager.bonuses.count();
    for (let t = 0; t < 2000; t += 40) { g.update(40); env.clock.tick(40); }
    assert.equal(a.x, x, 'the survivor stands still');
    assert.equal(g.bonusManager.bonuses.count(), count, 'no new power-ups');
    g.stop();
});

test('Reverse twice at once stays reversed (and blue) until the last one ends', () => {
    const env = makeGame(3); const [a, b, c] = env.avatars;
    const one = pickUp(env, 'BonusEnemyFlashReverse', a);
    const two = pickUp(env, 'BonusEnemyFlashReverse', b);
    assert.equal(c.inverse, true, 'both on');
    one.off();
    assert.equal(c.inverse, true, 'one left');
    two.off();
    assert.equal(c.inverse, false, 'none left');
});

test('Reverse while a key is held: the turn flips at once, and flips back when it ends', () => {
    for (const name of ['BonusEnemyFlashReverse', 'BonusEnemyInverse']) {
        for (const dir of [1, -1]) {
            const env = makeGame(3); const [a, b, c] = env.avatars;
            const turned = () => { const from = c.angle; c.update(16); return Math.sign(c.angle - from); };
            c.steer(dir);
            assert.equal(turned(), dir, 'the way held');
            const speed = Math.abs(c.angularVelocity);
            const one = pickUp(env, name, a);
            assert.equal(turned(), -dir, 'reversed with no new key press');
            const two = pickUp(env, name, b);
            assert.equal(turned(), -dir, 'a second Reverse changes nothing');
            one.off();
            assert.equal(turned(), -dir, 'one left: still reversed');
            two.off();
            assert.equal(turned(), dir, 'over: the way held again');
            close(Math.abs(c.angularVelocity), speed, 1e-12, 'as fast as before');
            c.steer(0);
            pickUp(env, name, a);
            assert.equal(turned(), 0, 'no key held: straight on');
        }
    }
});

test('Reverse during Square: a held key that is used up gives no extra right angle', () => {
    const env = makeGame(2); const [a, b] = env.avatars;
    pickUp(env, 'BonusSelfFlashSquare', a);
    a.steer(1); a.update(16);
    const start = a.angle;
    const reverse = pickUp(env, 'BonusEnemyFlashReverse', b);
    for (let t = 0; t < 500; t += 16) { a.update(16); }
    reverse.off();
    for (let t = 0; t < 500; t += 16) { a.update(16); }
    assert.equal(a.angle, start, 'no turn when Reverse comes or goes');
});

test('Square: a quick second tap the same way waits until the curve has cleared its line (Flash: 3 frames)', () => {
    const env = makeGame(2); const [a] = env.avatars;
    pickUp(env, 'BonusSelfFlashSquare', a);
    const start = a.angle;
    a.steer(1); a.update(10); a.steer(0); a.update(10); a.steer(1); a.update(10); a.steer(0);
    close((a.angle - start) / (Math.PI / 2), 1, 1e-9, 'one right angle');
    a.steer(-1); a.update(10); a.steer(0);
    close((a.angle - start) / (Math.PI / 2), 0, 1e-9, 'the other way is fine at once');
    a.update(130); a.steer(-1); a.update(10); a.steer(0);
    close((a.angle - start) / (Math.PI / 2), -1, 1e-9, 'the same way after 3 frames');
});

test('Square while a key is held: one right angle at once, then the held key does nothing more', () => {
    for (const dir of [1, -1]) {
        const env = makeGame(2); const [a] = env.avatars;
        a.steer(dir); a.update(16);
        const start = a.angle;
        pickUp(env, 'BonusSelfFlashSquare', a);
        a.update(16);
        close((a.angle - start) / (Math.PI / 2), dir, 1e-9, 'one right angle the way held');
        for (let t = 0; t < 1000; t += 16) { a.update(16); }
        close((a.angle - start) / (Math.PI / 2), dir, 1e-9, 'and no more while it stays held');
        env.clock.tick(15000);
        const after = a.angle;
        a.update(100);
        assert.ok(dir * (a.angle - after) > 0, 'Square over, the key still held turns smoothly again');
        a.steer(0);
    }
});

test('Square with Reverse while a key is held: the right angle goes the reversed way', () => {
    const env = makeGame(2); const [a, b] = env.avatars;
    pickUp(env, 'BonusEnemyFlashReverse', b);
    a.steer(-1); a.update(16);
    const start = a.angle;
    pickUp(env, 'BonusSelfFlashSquare', a);
    a.update(16);
    close((a.angle - start) / (Math.PI / 2), 1, 1e-9, 'left held, reversed: one right angle right');
});

test('a curve that crashes on a power-up still takes it, like the Flash game', () => {
    const env = makeGame(2); const [a, b] = env.avatars; const g = env.game;
    g.onStart();
    b.setPosition(5, 5); b.setVelocity(0);
    a.setPosition(g.size / 2, g.size / 2); a.setAngle(0);
    g.world.addBody(new env.ctx.AvatarBody(a.x + px(2), a.y, b));
    const bonus = new env.ctx.BonusEnemyFlashThick(a.x + px(2), a.y);
    g.bonusManager.add(bonus);
    g.update(16);
    assert.ok(!a.alive, 'crashed');
    assert.ok(!g.bonusManager.bonuses.exists(bonus), 'and took the power-up');
    g.stop();
});

test('round start: the lead-in reaches the screens as a line (short moves while drawing), not one jump', () => {
    const ctx = load();
    const sent = [];
    const game = vm.runInContext(`(function (sent) {
        var room = new Room('flash');
        room.controller = { clients: new Collection() };
        for (var i = 0; i < 2; i++) { room.addPlayer(new Player({ id: i }, 'P' + i)); }
        var game = new Game(room);
        game.avatars.items.forEach(function (a) {
            a.on('position', function () { sent.push([a.id, a.printing, a.x, a.y]); });
        });
        game.inRound = true; game.started = true;
        game.onRoundNew();
        return game;
    })`, ctx)(sent);
    for (const a of game.avatars.items) {
        const drawn = sent.filter(e => e[0] === a.id && e[1]);
        assert.ok(drawn.length > 2, 'several moves while drawing');
        for (let i = 1; i < drawn.length; i++) {
            assert.ok(Math.hypot(drawn[i][2] - drawn[i - 1][2], drawn[i][3] - drawn[i - 1][3]) <= 1, 'no move longer than a unit (a screen would start a new line)');
        }
        close(toPx(Math.hypot(drawn[drawn.length - 1][2] - drawn[0][2], drawn[drawn.length - 1][3] - drawn[0][3])), 20, 1e-6, 'all 20 px of it');
    }
});

// --- Collisions, like the Flash collision field (class_33): lines are flat-ended rectangles as wide as
// the line; a head tests the rectangle it swept this frame, a quarter pixel narrower each side.
function lineEnv() {
    const env = makeGame(2);
    const [a, b] = env.avatars;
    env.game.world.clear(); env.game.world.activate();
    a.printing = true; b.printing = true;
    // b's line: straight down x = 300 px, from y = 100 to 400 px, a point every 3 px (like a moving curve)
    const drawLine = (fromY, toY) => {
        b.lastBodyX = null;
        b.setAngle(Math.PI / 2);
        for (let y = fromY; y <= toY + 1e-9; y += 3) { env.game.onPoint({ avatar: b, x: px(300), y: px(y) }); }
    };
    // a's head: one 3.6 px frame towards (x, y) along angle
    const headAt = (x, y, angle) => {
        a.setAngle(angle);
        a.setPosition(px(x) - Math.cos(angle) * px(3.6), px(y) - Math.sin(angle) * px(3.6));
        a.setPosition(px(x), px(y));
        return env.game.world.getBody(a.body) !== null;
    };
    return { env, a, b, drawLine, headAt };
}

test('collisions: head-on, a curve dies when its centre reaches the other line\'s edge (3 px from its middle)', () => {
    const { drawLine, headAt } = lineEnv();
    drawLine(100, 400);
    assert.equal(headAt(300 - 3.3, 250, 0), false, '3.3 px short of the middle: alive');
    assert.equal(headAt(300 - 2.7, 250, 0), true, '2.7 px short of the middle: dead');
    assert.equal(headAt(300 + 3.3, 250, Math.PI), false, 'from the other side, 3.3 px: alive');
    assert.equal(headAt(300 + 2.7, 250, Math.PI), true, 'from the other side, 2.7 px: dead');
});

test('collisions: side by side, two lines touch when their edges meet (5.75 px apart, Flash rounding)', () => {
    const { drawLine, headAt } = lineEnv();
    drawLine(100, 400);
    assert.equal(headAt(300 - 5.9, 250, Math.PI / 2), false, '5.9 px apart: alive');
    assert.equal(headAt(300 - 5.6, 250, Math.PI / 2), true, '5.6 px apart: dead');
});

test('collisions: walls, like the Flash game: head-on the centre reaches the wall, along it the line\'s edge', () => {
    const { env, a } = lineEnv();
    const size = toPx(env.game.world.size);
    const at = (x, y, angle) => {
        a.setAngle(angle);
        a.setPosition(px(x) - Math.cos(angle) * px(3.6), px(y) - Math.sin(angle) * px(3.6));
        a.setPosition(px(x), px(y));
        return env.game.isOutside(a.body);
    };
    assert.equal(at(0.3, 300, Math.PI), false, 'head-on, 0.3 px from the left wall');
    assert.equal(at(-0.3, 300, Math.PI), true, 'head-on, past the left wall');
    assert.equal(at(size - 0.3, 300, 0), false, 'head-on, 0.3 px from the right wall');
    assert.equal(at(3, 300, Math.PI / 2), false, 'along the left wall, 3 px out');
    assert.equal(at(2.5, 300, Math.PI / 2), true, 'along the left wall, 2.5 px out (edge past the wall)');
});

test('collisions: line ends are square; a 15 px hole lets a 6 px curve through anywhere it fits', () => {
    const { b, env, drawLine, headAt } = lineEnv();
    drawLine(100, 240);
    // The hole: b stops drawing at 240 px and starts again at 255 px
    b.printing = false; env.game.onPoint({ avatar: b, x: px(300), y: px(240) });
    b.printing = true; drawLine(255, 400);
    // Through the middle (247.5 px), and up to 4.75 px either side, the head fits
    for (const y of [247.5, 243, 252]) {
        assert.equal(headAt(300 + 4, y, 0), false, 'through the hole at ' + y + ' px');
    }
    // Nearer the ends than half the head, it clips the square end
    assert.equal(headAt(300 + 4, 242, 0), true, 'clips the top end');
    assert.equal(headAt(300 + 4, 253, 0), true, 'clips the bottom end');
    // Just past the corner of an end (no round cap sticking out)
    assert.equal(headAt(300, 240 + 2.75 + 0.3, 0), false, 'past the square corner');
});

test('collisions: a curve never hits the line it is drawing, even turning as tight as it can, until it comes round again', () => {
    const env = makeGame(2);
    const [a] = env.avatars;
    env.game.world.clear(); env.game.world.activate();
    a.setPosition(px(380), px(380)); a.setAngle(0); a.printManager.distance = 1e9;
    a.printing = true;
    for (const factor of [1, -1]) {
        a.steer(factor);
        for (let t = 0; t < 1600; t += 40) {
            a.update(40);
            assert.equal(env.game.world.getBody(a.body), null, 'own line at ' + t + ' ms');
        }
    }
    // Keep circling: one turn later it runs into its own line
    let hit = false;
    for (let t = 0; t < 2000 && !hit; t += 40) { a.update(40); hit = env.game.world.getBody(a.body) !== null; }
    assert.ok(hit, 'a full circle hits its own line');
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
