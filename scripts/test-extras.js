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
    config.setLook('curvytron');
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

test('new rooms start on the Achtung preset, and every preset applies and is recognised', () => {
    const room = new ctx.Room('p');
    assert.equal(room.config.getMatchingNightPreset(), 'achtung');
    assert.equal(room.config.getMode(), 'classic');
    assert.equal(room.config.getLook(), 'flash');
    assert.equal(room.config.arcade, false);
    assert.equal(room.config.getBonuses().length, 0, 'Achtung: no power-ups');
    assert.equal(room.config.getActiveExperiments().length, 0, 'Achtung: no extras');
    room.config.applyNightPreset('lan');
    assert.equal(room.config.bonuses.BonusSelfBomb, false, 'LAN night: no Bomb');
    assert.equal(room.config.bonuses.BonusEnemyCheese, false, 'LAN night: no Cheese');
    assert.equal(room.config.getActiveExperiments().sort().join(), 'awards,jump');
    for (const name of Object.keys(room.config.nightPresets)) {
        assert.equal(room.config.applyNightPreset(name), true);
        assert.equal(room.config.getMatchingNightPreset(), name, name + ' matches after applying');
    }
    room.config.applyNightPreset('og');
    assert.equal(room.config.getLook(), 'og');
    assert.equal(room.config.getActiveExperiments().length, 0);
    assert.equal(room.config.getBonuses().length, 0);
    room.config.setExperiment('jump', true);
    assert.equal(room.config.getMatchingNightPreset(), null, 'any tweak makes it custom');
    assert.equal(room.config.applyNightPreset('nope'), false);
});

test('curated presets add at most two ways out of a trap', () => {
    const escapes = ['jump'];
    const escapeBonuses = ['BonusSelfBomb', 'BonusEnemyCheese', 'BonusGameClear', 'BonusGameBorderless'];
    const room = new ctx.Room('c');
    for (const name of ['achtung', 'lan', 'og', 'royale']) {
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
    other.config.setLook(data.look);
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

test('jump: in Battle Royale every storm phase gives one jump back', () => {
    const game = makeGame(['jump'], 2, 'royale');
    const jump = game.experiments.get('jump');
    freeze(game);
    const [a] = game.avatars.items;
    game.update(16);
    assert.equal(jump.left[a.id], 1);
    game.zone.elapsed = game.zone.segments[0][6] + game.zone.segments[0][7] + 10;
    game.update(16);
    game.update(16);
    assert.equal(jump.left[a.id], 2, 'one more at phase 2');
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
