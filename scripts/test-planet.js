// Rule checks for the Planet (3D) world, run on the real server code.
// Usage: node scripts/test-planet.js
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
    room.config.setPlanet(options.planet !== false);
    if (options.experiments) { options.experiments.forEach(function (name) { room.config.setExperiment(name, true); }); }
    if (typeof(options.mapSize) === 'number') { room.config.setVariable('mapSize', options.mapSize); }
    if (typeof(options.holeSize) === 'number') { room.config.setVariable('holeSize', options.holeSize); }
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
const len = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
const still = avatar => { avatar.velocity = 0; avatar.updateVelocities(); };
// Put a curve at a point of the planet (given as a direction), heading along h
const put = (game, avatar, dir, h) => {
    const p = game.planet.project(dir);
    avatar.setPosition(p[0], p[1], p[2]);
    avatar.setHeading(game.planet.makeTangent(h.slice(0), game.planet.normalize(dir.slice(0))));
};

test('planet radius keeps the same area as the flat map, and the option is off by default', () => {
    const game = makeGame('classic', 6);
    assert.ok(game.planet, 'planet is on');
    assert.ok(Math.abs(4 * Math.PI * game.planet.radius ** 2 - game.size ** 2) < 1e-6);
    assert.ok(game.world instanceof ctx.PlanetWorld);
    assert.equal(makeGame('classic', 2, { planet: false }).planet, null);
    const room = new ctx.Room('fresh');
    assert.equal(room.config.planet, false);
    assert.equal(room.config.serialize().planet, false);
});

test('curves spawn on the surface and keep driving on it', () => {
    const game = makeGame('classic', 4);
    game.avatars.items.forEach(a => assert.ok(Math.abs(len(a) - game.planet.radius) < 1e-6, 'spawned on the surface'));
    const a = game.avatars.items[0];
    for (let i = 0; i < 300; i++) { a.updateAngularVelocity(i % 90 < 45 ? 1 : -1); a.update(1000 / 60); }
    assert.ok(Math.abs(len(a) - game.planet.radius) < 1e-6, 'still on the surface after 5 seconds of steering');
});

test('a straight line goes round the planet and comes back', () => {
    const game = makeGame('classic', 1);
    const a = game.avatars.items[0];
    put(game, a, [1, 0, 0], [0, 1, 0]);
    const start = [a.x, a.y, a.z];
    const lap = 2 * Math.PI * game.planet.radius / a.velocity * 1000;
    for (let t = 0; t < lap; t += 5) { a.updatePosition(5); }
    assert.ok(game.planet.getDistance(a.x, a.y, a.z, start[0], start[1], start[2]) < 0.5, 'back where it started');
});

test('no walls: driving for a long time never hits a border', () => {
    const game = makeGame('classic', 1);
    const a = game.avatars.items[0];
    for (let t = 0; t < 30000; t += 1000 / 60) { game.update(1000 / 60); }
    assert.ok(a.alive, 'a lone curve without a trail in its way survives');
});

test('trails kill in 3D, but not from the other side of the planet', () => {
    const game = makeGame('classic', 2);
    const [a, b] = game.avatars.items;
    still(a); still(b);
    put(game, a, [0, 0, 1], [1, 0, 0]);
    a.setPrinting(true); a.addPoint(a.x, a.y);
    put(game, b, [0, 0, -1], [1, 0, 0]);
    game.update(16);
    assert.ok(b.alive, 'same x and y on the far side is not a crash');
    put(game, b, [0.01, 0, 1], [0, 1, 0]);
    game.update(16);
    assert.ok(!b.alive, 'touching the trail kills');
});

test('royale on a planet: the storm is a shrinking cap and kills outside it', () => {
    const game = makeGame('royale', 3);
    assert.ok(game.zone && game.zone.planetZone, 'planet zone');
    const plan = game.zone.segments.map(s => s[3]);
    for (let i = 1; i < plan.length; i++) { assert.ok(plan[i] < plan[i - 1], 'every phase is smaller'); }
    assert.ok(Math.abs(plan[0] - Math.PI * game.planet.radius) < 0.01, 'starts as the whole planet');
    const [a, b, c] = game.avatars.items;
    game.zone.segments[0][3] = 10; game.zone.compute();
    const center = [game.zone.x, game.zone.y, game.zone.z];
    [a, b, c].forEach(still);
    put(game, a, center, [0, 1, 0]);
    put(game, b, center.map(v => -v), [0, 1, 0]);
    for (let t = 0; t < 2300; t += 100) { game.update(100); }
    assert.ok(a.alive && !b.alive, 'outside the cap dies after the grace time');
    const data = ctx.Zone.unserialize(JSON.parse(JSON.stringify(game.zone.serialize())));
    assert.ok(data.planetZone && Math.abs(data.radius - game.zone.radius) < 0.05, 'the client rebuilds the same cap');
});

test('black hole sits on the planet, pulls curves and swallows them', () => {
    const game = makeGame('blackhole', 2);
    const [a, b] = game.avatars.items;
    const pole = [game.mode.x, game.mode.y, game.mode.z];
    assert.ok(Math.abs(Math.sqrt(pole[0] ** 2 + pole[1] ** 2 + pole[2] ** 2) - game.planet.radius) < 1e-6);
    still(b);
    put(game, b, [1, 0, 0], [0, 0, 1]);
    put(game, a, [1, 1, 0], [0, 0, 1]);
    const before = game.planet.getBearing([a.x, a.y, a.z], a.heading, pole);
    for (let i = 0; i < 30; i++) { game.mode.update(16, 0); }
    const after = game.planet.getBearing([a.x, a.y, a.z], a.heading, pole);
    assert.ok(Math.abs(after) < Math.abs(before), 'heading turns towards the hole');
    put(game, a, [0, 1, 0.01], [0, 0, 1]);
    game.mode.update(16, 0);
    assert.ok(!a.alive, 'swallowed');
});

test('body swap on a planet swaps the 3D positions and headings', () => {
    const game = makeGame('swap', 2);
    const [a, b] = game.avatars.items;
    const pa = [a.x, a.y, a.z], pb = [b.x, b.y, b.z];
    game.mode.swap();
    assert.deepEqual([a.x, a.y, a.z], pb);
    assert.deepEqual([b.x, b.y, b.z], pa);
});

test('hot potato blast and bomb clear trails in 3D', () => {
    const game = makeGame('classic', 2, { arcade: true });
    const [a, b] = game.avatars.items;
    still(a); still(b);
    put(game, b, [0, 0, 1], [1, 0, 0]);
    b.setPrinting(true); b.addPoint(b.x, b.y);
    put(game, a, [0.02, 0, 1], [1, 0, 0]);
    const blasts = events(game, 'blast');
    new ctx.BonusSelfBomb(0, 0, 0).applyTo(a, game);
    assert.equal(blasts.length, 1);
    assert.equal(blasts[0].length, 4, 'blast carries z');
    const probe = new ctx.Body(b.x, b.y, 0.5); probe.z = b.z;
    assert.equal(game.world.getBody(probe), null, 'trail gone');
});

test('bonuses pop on the surface, Borderless never does', () => {
    const game = makeGame('classic', 2, { arcade: true });
    assert.ok(!game.room.config.getBonuses().map(b => b.name).includes('BonusGameBorderless'));
    for (let i = 0; i < 5; i++) { game.bonusManager.spawnRandom(); }
    assert.ok(game.bonusManager.bonuses.count() > 0);
    game.bonusManager.bonuses.items.forEach(bonus => assert.ok(Math.abs(len(bonus) - game.planet.radius) < 1e-6));
});

test('only planet-friendly extras run on a planet', () => {
    const game = makeGame('classic', 2, { experiments: ['jump', 'portals', 'ak47', 'shield', 'revenge'] });
    assert.equal(JSON.stringify(game.room.config.getActiveExperiments().sort()), '["jump","shield"]');
    const flat = makeGame('classic', 2, { planet: false, experiments: ['jump', 'portals'] });
    assert.equal(JSON.stringify(flat.room.config.getActiveExperiments().sort()), '["jump","portals"]');
});

test('closing walls on a planet makes a temporary cap', () => {
    const game = makeGame('classic', 2, { arcade: true });
    new ctx.BonusGameClosingWalls(0, 0, 0).applyTo(game.avatars.items[0], game);
    assert.ok(game.zone && game.zone.planetZone && game.zone.vanish);
    game.update(20000);
    assert.equal(game.zone, null);
});

test('hot potato on a planet: the bomb hunts along the surface and the blast is 3D', () => {
    const game = makeGame('potato', 3);
    const [a, b, c] = game.avatars.items;
    [a, b, c].forEach(still);
    put(game, a, [0, 0, 1], [1, 0, 0]);
    put(game, b, [0, 1, 1], [1, 0, 0]);
    put(game, c, [0, 0, -1], [1, 0, 0]);
    game.mode.delay = 0;
    game.mode.give(a, 6000, true);
    const target = () => game.planet.getBearing([a.x, a.y, a.z], a.heading, [b.x, b.y, b.z]);
    const before = Math.abs(target());
    for (let i = 0; i < 40; i++) { game.mode.update(16, 0); }
    assert.equal(game.mode.target, b, 'nearest rival along the surface');
    assert.ok(Math.abs(target()) < before, 'carrier turns towards the target');
    const blasts = events(game, 'blast');
    put(game, b, [0.03, 0, 1], [1, 0, 0]);
    game.mode.cooldown = 1e9;
    game.mode.fuse = 1;
    game.mode.update(16, 0);
    assert.ok(!a.alive && !b.alive && c.alive, 'carrier and bystander die, the far side lives');
    assert.equal(blasts[0].length, 4, 'blast carries z');
});

test('royale redeploy on a planet comes back on the surface, inside the storm, facing its centre', () => {
    const game = makeGame('royale', 2);
    const [a, b] = game.avatars.items;
    [a, b].forEach(still);
    game.zone.segments[0][3] = 60; game.zone.compute();
    const center = [game.zone.x, game.zone.y, game.zone.z];
    put(game, a, center, [0, 1, 0]);
    game.kill(b, null, 0);
    game.update(4100);
    assert.ok(b.alive, 'back');
    assert.ok(Math.abs(len(b) - game.planet.radius) < 1e-6, 'on the surface');
    assert.ok(game.zone.contains(b.x, b.y, 0, b.z), 'inside the storm');
    assert.ok(Math.abs(game.planet.getBearing([b.x, b.y, b.z], b.heading, center)) < 0.01, 'facing the centre');
    const fast = makeGame('royale', 2);
    assert.ok(fast.zone.segments[0][8] === ctx.Zone.royaleFastPhases[0][0], 'fast storm rule on a planet');
});

test('Loop Royale always plays flat, even with Planet on', () => {
    const game = makeGame('loop', 2, { experiments: ['portals'] });
    assert.equal(game.planet, null);
    assert.ok(game.room.config.planet, 'the room keeps the Planet setting for the other modes');
    assert.ok(game.room.config.getActiveExperiments().includes('portals'), 'flat extras stay available');
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
