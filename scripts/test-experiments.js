// Rule checks for the experimental options (portals, AK-47, time echoes, jump), run on the real server code.
// Usage: node scripts/test-experiments.js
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

// A game in the middle of a round with the given experiments on
const makeGame = vm.runInContext(`(function (experiments, players, mode) {
    var room = new Room('test');
    room.controller = { clients: new Collection() };
    resetConfig(room.config);
    room.config.setMode(mode || 'classic');
    for (var i = 0; i < experiments.length; i++) { room.config.setExperiment(experiments[i], true); }
    for (i = 0; i < players; i++) { room.addPlayer(new Player({ id: i }, 'P' + i)); }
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
const events = (game) => { const list = []; game.on('experiment', d => list.push(d)); return list; };
const place = (avatar, x, y, angle, still) => {
    avatar.setPosition(x, y); avatar.setAngle(angle);
    if (still) { avatar.velocity = 0; avatar.updateVelocities(); }
};
const freeze = (game) => { for (const av of game.avatars.items) { place(av, 5 + av.id * 4, 5, Math.PI / 2, true); } };

test('room config: experiments are off by default, toggle, serialize and reload', () => {
    const room = new ctx.Room('cfg');
    ctx.resetConfig(room.config);
    assert.equal(room.config.getActiveExperiments().length, 0);
    assert.equal(room.config.setExperiment('portals', true), true);
    assert.equal(room.config.setExperiment('nope', true), false);
    const data = JSON.parse(JSON.stringify(room.config.serialize()));
    assert.equal(data.experiments.portals, true);
    const other = new ctx.Room('cfg2');
    ctx.resetConfig(other.config);
    other.config.setExperiments(data.experiments);
    assert.equal(other.config.getActiveExperiments().join(), 'portals');
    assert.equal(new ctx.Game(room).experiments.experiments.length, 1);
    assert.equal(new ctx.Game(other).experiments.get('portals').name, 'portals');
});

test('no experiments: the manager does nothing and sends nothing', () => {
    const game = makeGame([], 2);
    const list = events(game);
    for (let t = 0; t < 30000; t += 100) { game.update(100); }
    assert.equal(list.length, 0);
});

test('portals: a fixed pair opens, a curve goes in one and out the other with the same heading', () => {
    const game = makeGame(['portals'], 2);
    const portals = game.experiments.get('portals');
    assert.equal(portals.pairs.length, 1, 'fixed pair opened at start');
    freeze(game);
    const pair = portals.pairs[0];
    pair.a = [30, 30]; pair.b = [80, 70];
    const [a] = game.avatars.items;
    place(a, 28, 30, 0, true);
    game.update(16);
    assert.ok(Math.abs(a.x - (80 + portals.radius + a.radius + 0.6)) < 0.01 && Math.abs(a.y - 70) < 0.01, 'came out of the exit: ' + a.x + ',' + a.y);
    assert.equal(a.angle, 0, 'same heading');
    assert.ok(a.graceTime > 0, 'short grace after teleport');
    // Moving away from the exit does not suck it back in
    game.update(16);
    assert.ok(a.x > 80);
});

test('portals: the Portal Gun opens a pair in front of the curve, and it closes after a while', () => {
    const game = makeGame(['portals'], 2);
    const portals = game.experiments.get('portals');
    freeze(game);
    const [a] = game.avatars.items;
    place(a, 50, 50, 0, true);
    portals.onPickup(a);
    assert.equal(portals.pairs.length, 2);
    const gun = portals.pairs[1];
    assert.ok(Math.abs(gun.a[0] - 68) < 0.01 && Math.abs(gun.a[1] - 50) < 0.01, 'entrance 18 units ahead');
    assert.ok(gun.arm > 0, 'the exit shows up before it works');
    const probe = { x: gun.a[0] - 1, y: gun.a[1], angle: 0 };
    assert.equal(portals.tryTeleport(probe, 0.6), false, 'not armed yet');
    portals.update(portals.armTime);
    assert.equal(portals.tryTeleport(probe, 0.6), true, 'armed after a second');
    for (let t = 0; t < portals.gunLifetime + 200; t += 100) { portals.update(100); }
    assert.equal(portals.pairs.length, 1, 'gun pair closed, fixed pair stays');
});

test('pickups spawn on the map and are caught by touching them', () => {
    const game = makeGame(['ak47'], 2);
    const list = events(game);
    freeze(game);
    // The gun is rare (weight 0.4): wait long enough for one
    for (let t = 0; t < 120000 && !game.experiments.pickups.length; t += 100) { game.update(100); }
    const pickup = game.experiments.pickups[0];
    assert.ok(pickup && pickup.kind === 'ak47', 'a gun pickup spawned');
    const [a] = game.avatars.items;
    place(a, pickup.x, pickup.y, 0, true);
    game.update(16);
    assert.equal(game.experiments.pickups.length, 0, 'caught');
    assert.ok(list.some(e => e.type === 'gun' && e.avatar === a.id && e.time > 0), 'armed');
});

test('AK-47: bullets punch holes in trails', () => {
    const game = makeGame(['ak47'], 2);
    const guns = game.experiments.get('ak47');
    freeze(game);
    const [a, b] = game.avatars.items;
    for (let y = 20; y <= 80; y += 0.5) { game.world.addBody(new ctx.AvatarBody(60, y, b)); }
    place(a, 40, 50, 0, true);
    guns.fire(a);
    for (let t = 0; t < 600; t += 16) { guns.updateBullets(16); }
    assert.equal(guns.bullets.length, 0, 'bullet stopped');
    assert.equal(game.world.getBody(new ctx.Body(60, 50, 0.3)), null, 'hole in the wall of trail');
    assert.ok(game.world.getBody(new ctx.Body(60, 30, 0.3)), 'rest of the trail is still there');
});

test('AK-47: by default bullets fly past heads and only cut trails', () => {
    const game = makeGame(['ak47'], 3);
    freeze(game);
    const [a, b] = game.avatars.items;
    place(a, 40, 50, 0, true);
    place(b, 55, 50, Math.PI / 2, true);
    game.experiments.get('ak47').onPickup(a);
    for (let t = 0; t < 800; t += 16) { game.update(16); }
    assert.equal(b.alive, true, 'not lethal without "Lethal bullets"');
});

test('AK-47: with Lethal bullets, a bullet kills the head it hits and credits the shooter', () => {
    const game = makeGame(['ak47', 'ak47kills'], 3);
    const guns = game.experiments.get('ak47');
    freeze(game);
    const [a, b, c] = game.avatars.items;
    const deaths = [];
    b.on('die', d => deaths.push(d));
    place(a, 40, 50, 0, true);
    place(b, 55, 50, Math.PI / 2, true);
    guns.onPickup(a);
    for (let t = 0; t < 800; t += 16) { game.update(16); }
    assert.equal(b.alive, false, 'target dead');
    assert.equal(deaths[0].reason, 'shot');
    assert.equal(deaths[0].killer, a);
    assert.ok(a.alive && c.alive);
});

test('jump: no trail and no crash while in the air, 3 jumps per round', () => {
    const game = makeGame(['jump'], 2);
    const jump = game.experiments.get('jump');
    const [a, b] = game.avatars.items;
    place(b, 5, 5, Math.PI / 2, true);
    for (let y = 20; y <= 80; y += 0.5) { game.world.addBody(new ctx.AvatarBody(60, y, b)); }
    place(a, 56, 50, 0);
    a.printManager.start();
    assert.ok(game.experiments.jump(a) === undefined && jump.left[a.id] === 2);
    assert.equal(a.printing, false, 'no trail in the air');
    for (let t = 0; t < 600; t += 16) { game.update(16); }
    assert.ok(a.alive, 'jumped over the trail');
    assert.ok(a.x > 62);
    for (let t = 0; t < 300; t += 16) { game.update(16); }
    assert.equal(a.printing, true, 'trail is back after landing');
    jump.airborne = {}; game.experiments.jump(a);
    jump.airborne = {}; game.experiments.jump(a);
    jump.airborne = {}; assert.equal(jump.jump(a), false, 'out of jumps');
    game.onRoundNew();
    assert.equal(jump.left[a.id], 3, 'refilled on a new round');
});

test('time echoes: warn, split, and the echo trail kills', () => {
    const game = makeGame(['echoes'], 2);
    const echoes = game.experiments.get('echoes');
    const list = events(game);
    const [a, b] = game.avatars.items;
    place(a, 30, 60, 0); place(b, 75, 15, Math.PI, true);
    a.setAngularVelocity(0.0015);
    for (let t = 0; t < echoes.firstSplit - 1000; t += 16) { game.update(16); }
    assert.ok(list.some(e => e.type === 'echo:warn'), 'warned');
    for (let t = 0; t < 1100; t += 16) { game.update(16); }
    const spawned = list.filter(e => e.type === 'echo');
    assert.ok(spawned.length >= 1, 'echoes spawned');
    for (let t = 0; t < 1500; t += 16) { game.update(16); }
    assert.ok(list.some(e => e.type === 'echo:p' && e.p === 1), 'echo draws a trail');
    // Drop b on a fresh echo trail point
    const echo = echoes.echoes.find(e => e.printing);
    assert.ok(echo, 'an echo is printing');
    const deaths = []; b.on('die', d => deaths.push(d));
    place(b, echo.lastX, echo.lastY, 0, true);
    b.graceTime = 0;
    game.update(1);
    assert.equal(b.alive, false, 'echo trail is lethal');
    assert.equal(deaths[0].reason, 'echo');
});

test('superposition: pickup splits, branch steers mirrored and draws a lethal trail', () => {
    const game = makeGame(['quantum'], 2);
    const quantum = game.experiments.get('quantum');
    const list = events(game);
    const [a, b] = game.avatars.items;
    place(a, 20, 60, 0); place(b, 80, 80, Math.PI, true);
    a.printManager.start();
    const pickup = game.experiments.spawnPickup(quantum);
    pickup.x = a.x; pickup.y = a.y;
    game.update(16);
    const branch = quantum.getBranch(a);
    assert.ok(branch, 'split on pickup');
    assert.ok(list.some(e => e.type === 'q:split' && e.owner === a.id));
    const before = branch.angle;
    a.setAngularVelocity(0.002);
    for (let t = 0; t < 400; t += 16) { game.update(16); }
    assert.ok(a.angle > 0, 'owner turned one way');
    assert.ok(branch.angle < before, 'branch turned the other way');
    a.setAngularVelocity(0);
    for (let t = 0; t < 1500; t += 16) { game.update(16); }
    assert.ok(list.some(e => e.type === 'q:p' && e.p === 1), 'branch draws a trail');
    // Drop b on a branch trail point
    const deaths = []; b.on('die', d => deaths.push(d));
    place(b, branch.lastX, branch.lastY, 0, true);
    b.graceTime = 0;
    game.update(1);
    assert.equal(b.alive, false, 'branch trail is lethal');
    assert.equal(deaths[0].reason, 'quantum');
    assert.equal(deaths[0].killer, a, 'kill credit goes to the owner');
});

test('superposition: a crash collapses onto the surviving branch', () => {
    const game = makeGame(['quantum'], 2);
    const quantum = game.experiments.get('quantum');
    const list = events(game);
    const [a, b] = game.avatars.items;
    place(a, 30, 50, 0); place(b, 80, 80, Math.PI, true);
    quantum.split(a);
    for (let t = 0; t < 800; t += 16) { game.update(16); }
    const branch = quantum.getBranch(a);
    assert.ok(branch, 'still split');
    const bx = branch.x, by = branch.y;
    // Send the owner into the wall
    place(a, 0.3, 50, Math.PI);
    a.graceTime = 0;
    game.update(16);
    assert.equal(a.alive, true, 'saved by the branch');
    assert.ok(Math.abs(a.x - bx) < 1 && Math.abs(a.y - by) < 1, 'became the branch');
    assert.equal(quantum.getBranch(a), null, 'superposition is over');
    assert.ok(list.some(e => e.type === 'q:end' && e.why === 'save'));
    // No branch now: the next crash kills
    place(a, 0.3, 50, Math.PI);
    a.graceTime = 0;
    game.update(16);
    assert.equal(a.alive, false, 'second crash kills');
});

test('superposition: storm and other mode deaths are not saved', () => {
    const game = makeGame(['quantum'], 2);
    const quantum = game.experiments.get('quantum');
    const [a] = game.avatars.items;
    place(a, 50, 50, 0);
    quantum.split(a);
    for (let t = 0; t < 800; t += 16) { game.update(16); }
    game.kill(a, null, 0, 'storm');
    assert.equal(a.alive, false);
});

test('superposition: the branch can crash on its own, and the timer collapses it', () => {
    const game = makeGame(['quantum'], 2);
    const quantum = game.experiments.get('quantum');
    const list = events(game);
    const [a, b] = game.avatars.items;
    // No random power-ups or pickups: one could speed the curve up or refresh the timer
    game.bonusManager.stop(); game.bonusManager.clear();
    game.experiments.pickups.length = 0; game.experiments.pickupTimer = Infinity;
    place(a, 30, 50, 0); place(b, 80, 80, Math.PI, true);
    const branch = quantum.split(a);
    branch.angle = Math.PI / 2;
    branch.x = 50; branch.y = game.world.size - 3;
    for (let t = 0; t < 1000; t += 16) { game.update(16); }
    assert.ok(list.some(e => e.type === 'q:end' && e.why === 'crash'), 'branch crashed on the wall');
    assert.equal(a.alive, true, 'owner lives on');
    place(a, 20, 44, 0);
    // Slow, so both branches stay on the map until the timer runs out
    a.setVelocity(4);
    quantum.split(a);
    for (let t = 0; t < quantum.duration + 100 && a.alive; t += 16) { game.update(16); }
    assert.ok(list.some(e => e.type === 'q:warn'), 'warned before the collapse');
    assert.ok(list.some(e => e.type === 'q:end' && /^collapse/.test(e.why)), 'collapsed on time');
    assert.equal(quantum.getBranch(a), null);
});

test('everything on, eight bots, long match: no crash', () => {
    const game = makeGame(['portals', 'ak47', 'ak47kills', 'echoes', 'jump', 'revenge', 'shield', 'killcredit', 'awards', 'airdrops', 'slipstream', 'quantum'], 8, 'royale');
    for (const av of game.avatars.items) { av.printManager.start(); }
    for (let t = 0, i = 0; t < 90000 && game.inRound; t += 16, i++) {
        if (i % 40 === 0) {
            for (const av of game.avatars.items) {
                av.updateAngularVelocity([-1, 0, 1][Math.floor(Math.random() * 3)]);
                if (Math.random() < 0.05) { game.experiments.jump(av); }
            }
        }
        if (i % 300 === 0) { const types = game.experiments.getPickupTypes(); game.experiments.spawnPickup(types[i % types.length]); }
        game.update(16);
        if (game.getAliveAvatars().count() <= 1) { break; }
    }
    assert.ok(game.experiments.getState().length > 0);
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
