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
    config.setLook('curvytron');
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
    assert.equal(room.config.setExperiment('jump', true), true);
    assert.equal(room.config.setExperiment('nope', true), false);
    for (const gone of ['portals', 'ak47', 'echoes', 'revenge', 'shield', 'killcredit', 'airdrops', 'slipstream', 'quantum']) {
        assert.equal(room.config.setExperiment(gone, true), false, gone + ' is gone');
    }
    assert.deepEqual(Object.keys(room.config.experimentInfo).sort(), ['awards', 'jump']);
    const data = JSON.parse(JSON.stringify(room.config.serialize()));
    assert.equal(data.experiments.jump, true);
    const other = new ctx.Room('cfg2');
    ctx.resetConfig(other.config);
    other.config.setExperiments(data.experiments);
    assert.equal(other.config.getActiveExperiments().join(), 'jump');
    assert.equal(new ctx.Game(room).experiments.experiments.length, 1);
    assert.equal(new ctx.Game(other).experiments.get('jump').name, 'jump');
});

test('no experiments: the manager does nothing and sends nothing', () => {
    const game = makeGame([], 2);
    const list = events(game);
    for (let t = 0; t < 30000; t += 100) { game.update(100); }
    assert.equal(list.length, 0);
});

test('jump: no trail and no crash while in the air, 1 jump per round', () => {
    const game = makeGame(['jump'], 2);
    const jump = game.experiments.get('jump');
    const [a, b] = game.avatars.items;
    place(b, 5, 5, Math.PI / 2, true);
    for (let y = 20; y <= 80; y += 0.5) { game.world.addBody(new ctx.AvatarBody(60, y, b)); }
    place(a, 56, 50, 0);
    a.printManager.start();
    const sent = events(game);
    assert.ok(game.experiments.jump(a) === undefined && jump.left[a.id] === 0);
    assert.ok(sent.some(e => e.type === 'jump' && e.avatar === a.id && e.left === 0), 'everyone is told the jumps left');
    assert.equal(a.printing, false, 'no trail in the air');
    for (let t = 0; t < 600; t += 16) { game.update(16); }
    assert.ok(a.alive, 'jumped over the trail');
    assert.ok(a.x > 62);
    for (let t = 0; t < 300; t += 16) { game.update(16); }
    assert.equal(a.printing, true, 'trail is back after landing');
    jump.airborne = {}; assert.equal(jump.jump(a), false, 'out of jumps');
    game.onRoundNew();
    assert.equal(jump.left[a.id], 1, 'refilled on a new round');
});

test('everything on, eight bots, long match: no crash', () => {
    const game = makeGame(['jump', 'awards'], 8, 'royale');
    for (const av of game.avatars.items) { av.printManager.start(); }
    for (let t = 0, i = 0; t < 90000 && game.inRound; t += 16, i++) {
        if (i % 40 === 0) {
            for (const av of game.avatars.items) {
                av.updateAngularVelocity([-1, 0, 1][Math.floor(Math.random() * 3)]);
                if (Math.random() < 0.05) { game.experiments.jump(av); }
            }
        }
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
