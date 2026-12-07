// Rule checks for night presets, Mode Roulette, party extras and the gameplay review fixes,
// run on the real server code.
// Usage: node scripts/test-extras.js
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
vm.runInContext(`function resetConfig(config) {
    config.experiments = config.getDefaultExperiments();
    config.setArcade(false);
    config.setOg(false);
    for (var bonus in config.bonuses) { config.bonuses[bonus] = true; }
}`, ctx);

// A game in the middle of a round with the given extras on
const makeGame = vm.runInContext(`(function (experiments, players, mode, setup) {
    var room = new Room('test');
    room.controller = { clients: new Collection() };
    resetConfig(room.config);
    room.config.setMode(mode || 'classic');
    for (var i = 0; i < experiments.length; i++) { room.config.setExperiment(experiments[i], true); }
    for (i = 0; i < players; i++) { room.addPlayer(new Player({ id: i }, 'P' + i)); }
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
const events = (game) => { const list = []; game.on('experiment', d => list.push(d)); return list; };
const place = (avatar, x, y, angle, still) => {
    avatar.setPosition(x, y); avatar.setAngle(angle);
    if (still) { avatar.velocity = 0; avatar.updateVelocities(); }
};
const freeze = (game) => { for (const av of game.avatars.items) { place(av, 5 + av.id * 4, 5, Math.PI / 2, true); } };
const wall = (game, owner, x, fromY, toY) => { for (let y = fromY; y <= toY; y += 0.5) { game.world.addBody(new ctx.AvatarBody(x, y, owner)); } };

test('new rooms start on the LAN night preset, and every preset applies and is recognised', () => {
    const room = new ctx.Room('p');
    assert.equal(room.config.getMatchingNightPreset(), 'lan');
    assert.equal(room.config.arcade, true);
    assert.equal(room.config.bonuses.BonusSelfBomb, false, 'LAN night: no Bomb');
    assert.equal(room.config.bonuses.BonusEnemyCheese, false, 'LAN night: no Cheese');
    assert.equal(room.config.getActiveExperiments().sort().join(), 'airdrops,awards,jump,revenge,shield');
    for (const name of Object.keys(room.config.nightPresets)) {
        assert.equal(room.config.applyNightPreset(name), true);
        assert.equal(room.config.getMatchingNightPreset(), name, name + ' matches after applying');
    }
    room.config.applyNightPreset('og');
    assert.equal(room.config.og, true);
    assert.equal(room.config.getActiveExperiments().length, 0);
    assert.equal(room.config.getBonuses().length, 0);
    room.config.setExperiment('jump', true);
    assert.equal(room.config.getMatchingNightPreset(), null, 'any tweak makes it custom');
    assert.equal(room.config.applyNightPreset('nope'), false);
});

test('curated presets add at most two ways out of a trap', () => {
    const escapes = ['jump', 'portals', 'ak47'];
    const escapeBonuses = ['BonusSelfBomb', 'BonusEnemyCheese', 'BonusGameClear', 'BonusGameBorderless'];
    const room = new ctx.Room('c');
    for (const name of ['lan', 'og', 'royale']) {
        room.config.applyNightPreset(name);
        const bonuses = room.config.getBonuses().map(b => b.name);
        // Classic Clear and Borderless are part of the base game, count only the new escapes
        const count = escapes.filter(e => room.config.isExperimentOn(e)).length +
            escapeBonuses.filter(b => !['BonusGameClear', 'BonusGameBorderless'].includes(b) && bonuses.includes(b)).length;
        assert.ok(count <= 2, name + ' has ' + count + ' new escapes');
    }
});

test('presets serialize through the room config like a client would receive it', () => {
    const room = new ctx.Room('s');
    room.config.applyNightPreset('party');
    const data = JSON.parse(JSON.stringify(room.config.serialize()));
    const other = new ctx.Room('s2');
    other.config.setMode(data.mode);
    other.config.setArcade(data.arcade);
    other.config.setOg(data.og);
    other.config.setExperiments(data.experiments);
    for (const v in data.variables) { other.config.setVariable(v, data.variables[v]); }
    for (const b in data.bonuses) { other.config.setBonus(b, data.bonuses[b]); }
    assert.equal(other.config.getMatchingNightPreset(), 'party');
});

test('roulette: a different mode each round, from the pool, announced to everyone', () => {
    const game = makeGame([], 4, 'roulette');
    const modes = [];
    game.on('mode', d => { if (d.type === 'roulette') { modes.push(d.mode); } });
    for (let i = 0; i < 30; i++) { game.inRound = true; game.mode.onRoundNew(); }
    assert.equal(modes.length, 30);
    for (let i = 1; i < modes.length; i++) { assert.notEqual(modes[i], modes[i - 1], 'never the same twice in a row'); }
    for (const m of modes) { assert.ok(['classic', 'potato', 'blackhole', 'swap'].includes(m)); }
    assert.ok(new Set(modes).size >= 3, 'it actually varies');
    // The picked mode really runs: a potato round gets a potato
    game.mode.last = 'swap';
    while (game.mode.getCurrentName() !== 'potato') { game.mode.onRoundNew(); }
    game.mode.onStart();
    game.update(1600);
    assert.ok(game.mode.current.holder, 'potato round has a carrier');
});

test('royale storm: the first shrink starts after 13 s', () => {
    const zone = ctx.Zone.createRoyale(200);
    assert.equal(zone.segments[0][6], 13000);
});

test('revenge riders: a dead curve rides the edge and drops a wall that kills and scores', () => {
    const game = makeGame(['revenge'], 3);
    const revenge = game.experiments.get('revenge');
    const list = events(game);
    freeze(game);
    const [a, b, c] = game.avatars.items;
    const size = game.world.size;
    place(a, 3, size / 2, Math.PI, true);   // near the left edge
    game.kill(a, null, 0);
    assert.ok(revenge.riders[a.id], 'a is a rider now');
    assert.ok(list.some(e => e.type === 'rider' && e.avatar === a.id));
    // Steer: the rider moves along the edge
    const before = revenge.riders[a.id].p;
    game.experiments.onMove(a, 1);
    game.update(500);
    game.experiments.onMove(a, 0);
    assert.ok(revenge.riders[a.id].p !== before, 'rider moved');
    // Too early for a wall
    assert.equal(revenge.drop(a), false, 'first wall has a cooldown');
    for (let t = 0; t < revenge.firstCooldown; t += 100) { game.update(100); }
    game.experiments.jump(a);   // both keys while dead = drop a wall
    const w = revenge.riders[a.id].wall;
    assert.ok(w, 'wall dropped');
    for (let t = 0; t < revenge.growTime + 50; t += 16) { game.update(16); }
    assert.ok(w.bodies.length > 5, 'wall grew');
    // b drives into the wall: dies, a scores
    const mid = w.bodies[Math.floor(w.bodies.length / 2)];
    const deaths = [];
    b.on('die', d => deaths.push(d));
    place(b, mid.x, mid.y, 0, true);
    b.graceTime = 0;
    const score = a.score + a.roundScore;
    game.update(1);
    assert.equal(b.alive, false);
    assert.equal(deaths[0].reason, 'revenge');
    assert.equal(a.score + a.roundScore, score + 1, 'revenge kill scores (the round may have ended)');
    // One wall at a time: a new wall replaces the old one
    revenge.riders[a.id].cooldown = 0;
    revenge.drop(a);
    assert.ok(list.some(e => e.type === 'wall:clear' && e.id === w.id), 'old wall cleared');
    const left = game.world.getBody(new ctx.Body(mid.x, mid.y, 0.2));
    assert.ok(!left || left.killReason !== 'revenge', 'old wall points removed');
    assert.ok(c.alive);
});

test('revenge riders: nothing happens while alive, and a new round clears the riders', () => {
    const game = makeGame(['revenge'], 2);
    const revenge = game.experiments.get('revenge');
    const [a] = game.avatars.items;
    game.experiments.onMove(a, 1);
    assert.equal(Object.keys(revenge.riders).length, 0);
    game.kill(a, null, 0);
    assert.equal(Object.keys(revenge.riders).length, 1);
    game.experiments.onRoundNew();
    assert.equal(Object.keys(revenge.riders).length, 0);
});

test('underdog shield: last place gets one shield from the second round, it absorbs one crash', () => {
    const game = makeGame(['shield'], 3);
    const shield = game.experiments.get('shield');
    assert.equal(Object.keys(shield.shields).length, 0, 'nobody in round one');
    const [a, b, c] = game.avatars.items;
    a.score = 5; b.score = 3; c.score = 0;
    game.experiments.onRoundNew();
    game.experiments.onStart();
    assert.deepEqual(Object.keys(shield.shields).map(Number), [c.id]);
    freeze(game);
    wall(game, a, 60, 20, 80);
    place(c, 60, 50, 0, true);
    c.graceTime = 0;
    game.update(1);
    assert.ok(c.alive, 'first crash absorbed');
    assert.equal(shield.has(c), false, 'shield used up');
    for (let t = 0; t < 600; t += 16) { game.update(16); }
    place(c, 60, 40, 0, true);
    c.graceTime = 0;
    game.update(1);
    assert.equal(c.alive, false, 'second crash kills');
});

test('underdog shield: the bottom third with 6 or more players, never the leader', () => {
    const game = makeGame(['shield'], 7);
    const shield = game.experiments.get('shield');
    game.avatars.items.forEach((av, i) => { av.score = i * 2; });
    game.experiments.onRoundNew();
    assert.equal(Object.keys(shield.shields).length, 2);
});

test('kill credit: +1 for whoever\'s trail killed you, nothing for your own trail', () => {
    const game = makeGame(['killcredit'], 3);
    freeze(game);
    const [a, b, c] = game.avatars.items;
    wall(game, a, 60, 20, 80);
    place(b, 60, 50, 0, true);
    b.graceTime = 0;
    game.update(1);
    assert.equal(b.alive, false);
    assert.equal(a.roundScore, 1, 'a gets the kill');
    const before = c.roundScore;
    wall(game, c, 30, 20, 80);
    c.bodyCount += 100;
    place(c, 30, 50, 0, true);
    c.graceTime = 0;
    game.update(1);
    assert.equal(c.alive, false);
    assert.equal(c.roundScore, before, 'no point for your own trail');
});

test('awards: titles for kills, survival and self-crashes, sent before the game ends', () => {
    const game = makeGame(['awards'], 3);
    const awards = game.experiments.get('awards');
    const [a, b, c] = game.avatars.items;
    awards.onKill(b, a, null); awards.onKill(c, a, null);
    awards.onKill(b, b, null); awards.onKill(b, b, null);
    awards.get(c).survival = 42000;
    const list = awards.compute();
    const titles = Object.fromEntries(list.map(x => [x.title, x.avatar]));
    assert.equal(titles.Butcher, a.id);
    assert.equal(titles.Kamikaze, b.id);
    assert.equal(titles.Cockroach, c.id);
    const sent = events(game);
    game.end();
    assert.ok(sent.some(e => e.type === 'awards' && e.awards.length >= 3), 'awards event before end');
});

test('airdrops: each storm phase marks a target in the next zone, then a power-up lands there', () => {
    const game = makeGame(['airdrops'], 4, 'royale');
    const list = events(game);
    const pops = [];
    game.bonusManager.on('bonus:pop', b => pops.push(b));
    game.update(16);
    const drop = list.find(e => e.type === 'airdrop');
    assert.ok(drop, 'target shown at the first phase');
    const zone = game.zone;
    assert.ok(Math.hypot(drop.x - zone.nextX, drop.y - zone.nextY) <= zone.nextRadius, 'inside the next zone');
    for (let t = 0; t < 3100; t += 100) { game.update(100); }
    assert.ok(list.some(e => e.type === 'airdrop:land'));
    assert.ok(pops.some(b => b.constructor.name === 'BonusSelfMaster' && Math.abs(b.x - drop.x) < 0.1), 'Master landed on the target');
});

test('jump: in Battle Royale every storm phase gives one jump back', () => {
    const game = makeGame(['jump'], 2, 'royale');
    const jump = game.experiments.get('jump');
    freeze(game);
    const [a] = game.avatars.items;
    game.update(16);
    assert.equal(jump.left[a.id], 3);
    game.zone.elapsed = game.zone.segments[0][6] + game.zone.segments[0][7] + 10;
    game.update(16);
    game.update(16);
    assert.equal(jump.left[a.id], 4, 'one more at phase 2');
});

test('slipstream: a curve next to a trail goes faster, in open space it does not', () => {
    const run = (withTrail) => {
        const game = makeGame(['slipstream'], 2);
        const [a, b] = game.avatars.items;
        place(b, 5, 5, Math.PI / 2, true);
        if (withTrail) { for (let x = 10; x <= 120; x += 0.5) { game.world.addBody(new ctx.AvatarBody(x, 52.4, b)); } }
        place(a, 20, 50, 0);
        for (let t = 0; t < 2000; t += 16) { game.update(16); }
        return a.x;
    };
    const open = run(false), near = run(true);
    assert.ok(near > open + 3, 'slipstream: ' + near + ' vs ' + open);
});

test('time echoes: echo holes follow the room hole size', () => {
    const game = makeGame(['echoes'], 2, 'classic', room => room.config.setVariable('holeSize', -1));
    const echoes = game.experiments.get('echoes');
    const [a] = game.avatars.items;
    const echo = { owner: a };
    assert.equal(echoes.getHoleLength(echo), 0, 'no holes room: no echo holes');
    a.printManager.holeFactor = 0.7;
    for (let i = 0; i < 20; i++) { const h = echoes.getHoleLength(echo); assert.ok(h >= 2.79 && h <= 4.56, 'hole ' + h); }
});

test('experiment pickups follow the bonus quantity slider', () => {
    const slow = makeGame(['ak47'], 2, 'classic', room => room.config.setVariable('bonusRate', -1));
    const fast = makeGame(['ak47'], 2, 'classic', room => room.config.setVariable('bonusRate', 1));
    assert.ok(slow.experiments.pickupRateFactor > fast.experiments.pickupRateFactor);
});

test('portals: a pair left outside the storm closes, the fixed pair comes back inside', () => {
    const game = makeGame(['portals'], 2, 'royale');
    const portals = game.experiments.get('portals');
    freeze(game);
    const pair = portals.pairs[0];
    pair.a = [-40, -40];
    game.update(16);
    assert.ok(!portals.pairs.includes(pair), 'closed');
    for (let t = 0; t < 1600; t += 100) { game.update(100); }
    assert.equal(portals.pairs.length, 1, 'reopened');
    assert.ok(game.zone.contains(portals.pairs[0].a[0], portals.pairs[0].a[1]));
});

test('every extra can be turned on and off from the room settings', () => {
    const room = new ctx.Room('t');
    for (const name of Object.keys(room.config.experimentInfo)) {
        assert.equal(room.config.setExperiment(name, true), true, name);
        assert.equal(room.config.isExperimentOn(name), true);
        assert.equal(room.config.setExperiment(name, false), true);
        assert.equal(room.config.isExperimentOn(name), false);
        assert.ok(room.config.experimentInfo[name].group, name + ' has a settings group');
    }
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
