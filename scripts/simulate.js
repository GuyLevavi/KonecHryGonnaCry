// Headless game simulation for balancing and smoke tests.
//
// Runs the real server game code with simple bot drivers, no network and no browser.
// Usage: node scripts/simulate.js [mode] [players] [rounds] [--arcade] [--planet] [--map=<-1..1>] [--v1] [--quiet]
// --v1 switches off every mode rule (the v1 rules of Hot Potato, Body Swap and Battle Royale).
// Example: node scripts/simulate.js royale 24 1 --arcade
import { readFileSync, globSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const args = process.argv.slice(2);
const flags = args.filter(a => a.startsWith('--'));
const [mode = 'classic', players = '6', rounds = '3'] = args.filter(a => !a.startsWith('--'));
const quiet = flags.includes('--quiet');
const mapFlag = flags.find(f => f.startsWith('--map='));

// Same load order as scripts/build-server.js, without the launcher (which opens a port)
const files = ['src/server/dependencies.js'];
for (const pattern of ['src/shared/**/*.js', 'src/server/*/**/*.js']) {
    for (const f of globSync(pattern, { cwd: root }).sort()) {
        if (!files.includes(f)) { files.push(f); }
    }
}

// Virtual clock: the loop below runs synchronously, so real timers would never fire and
// power-up effects (which end with setTimeout) would last the whole round. These timers
// advance with simulated time instead.
const clock = { now: 0, timers: [] };
const vSetTimeout = (fn, ms, ...a) => { const t = { at: clock.now + (ms || 0), fn, a }; clock.timers.push(t); return t; };
const vClearTimeout = t => { clock.timers = clock.timers.filter(x => x !== t); };
const tick = step => {
    clock.now += step;
    let due;
    while ((due = clock.timers.filter(t => t.at <= clock.now)).length) {
        clock.timers = clock.timers.filter(t => t.at > clock.now);
        // Lobby and network timers have no clients to talk to here: ignore their errors
        due.sort((a, b) => a.at - b.at).forEach(t => { try { t.fn(...t.a); } catch { /* not simulated */ } });
    }
};
const context = vm.createContext({ require: createRequire(join(root, 'bin', 'x.cjs')), console, setTimeout: vSetTimeout, clearTimeout: vClearTimeout, setInterval: vSetTimeout, clearInterval: vClearTimeout, process, tick });
vm.runInContext(files.map(f => readFileSync(join(root, f), 'utf8')).join('\n'), context, { filename: 'server-bundle.js' });

const run = vm.runInContext(`(function (mode, players, rounds, arcade, mapSize, quiet, v1, planet) {
    var room = new Room('simulation');
    room.controller = { clients: new Collection() };
    room.config.setMode(mode);
    room.config.setArcade(arcade);
    room.config.setPlanet(planet);
    room.config.setVariable('bonusRate', 1);
    if (mapSize !== null) { room.config.setVariable('mapSize', mapSize); }
    if (v1) { room.config.getModeRules().forEach(function (rule) { room.config.setVariable(rule.id, 0); }); }

    for (var i = 0; i < players; i++) {
        var player = new Player({ id: i }, 'Bot ' + i);
        room.addPlayer(player);
    }

    var game = new Game(room),
        log = [],
        stats = { bonuses: {}, deaths: {}, roundTimes: [], blasts: 0, zoneEvents: 0, modeEvents: {} };

    game.on('zone', function () { stats.zoneEvents++; });
    game.on('blast', function () { stats.blasts++; });
    game.on('mode', function (data) { stats.modeEvents[data.type] = (stats.modeEvents[data.type] || 0) + 1; });
    game.bonusManager.on('bonus:pop', function (bonus) { stats.bonuses[bonus.constructor.name] = (stats.bonuses[bonus.constructor.name] || 0) + 1; });

    game.avatars.items.forEach(function (avatar) {
        avatar.on('die', function (data) {
            var reason = data.reason || (data.killer ? (data.killer === avatar ? 'own trail' : 'trail') : 'wall');
            stats.deaths[reason] = (stats.deaths[reason] || 0) + 1;
        });
    });

    // Bot driver: look ahead left, straight and right, steer towards the most open space
    var probe = new Body(0, 0, 0.8, null);

    // Follow the arc a curve would draw holding one key, and see how far it gets
    function planetClearance(avatar, move, holdFor) {
        var p = [avatar.x, avatar.y, avatar.z], h = avatar.heading.slice(0),
            speed = avatar.velocity / 1000, turn = move * avatar.angularVelocityBase * (avatar.inverse ? -1 : 1),
            step = 60, t;

        for (t = step; t <= 2400; t += step) {
            if (t <= holdFor) { game.planet.turn(p, h, turn * step); }
            p = game.planet.advance(p, h, speed * step);
            if (t < 150) { continue; }
            probe.x = p[0]; probe.y = p[1]; probe.z = p[2];
            if (game.zone && !game.zone.contains(p[0], p[1], 0, p[2])) { return t * 0.7; }
            if (game.world.getBody(probe)) { return t; }
            if (game.mode.name === 'blackhole' && game.planet.getDistance(p[0], p[1], p[2], game.mode.x, game.mode.y, game.mode.z) < game.mode.radius + 3) { return t; }
        }
        return t;
    }

    function clearance(avatar, move, holdFor) {
        if (game.planet) { return planetClearance(avatar, move, holdFor); }
        var x = avatar.x, y = avatar.y, angle = avatar.angle,
            speed = avatar.velocity / 1000, turn = move * avatar.angularVelocityBase * (avatar.inverse ? -1 : 1),
            step = 60, t;

        for (t = step; t <= 2400; t += step) {
            angle += (t <= holdFor ? turn : 0) * step;
            x += Math.cos(angle) * speed * step;
            y += Math.sin(angle) * speed * step;
            if (t < 150) { continue; }
            probe.x = x;
            probe.y = y;
            if (x < 1 || y < 1 || x > game.size - 1 || y > game.size - 1) { return t; }
            if (game.zone && !game.zone.contains(x, y)) { return t * 0.7; }
            if (game.world.getBody(probe)) { return t; }
            if (game.mode.name === 'blackhole' && Math.sqrt(Math.pow(x - game.mode.x, 2) + Math.pow(y - game.mode.y, 2)) < game.mode.radius + 3) { return t; }
        }
        return t;
    }

    // Where a curve would be after holding one key for a while
    function endPoint(avatar, move, time) {
        var angle = avatar.angle + move * avatar.angularVelocityBase * time,
            speed = avatar.velocity / 1000 * time;
        return [avatar.x + Math.cos(angle) * speed, avatar.y + Math.sin(angle) * speed];
    }

    // Hot Potato: the carrier chases the nearest curve, everyone else keeps away from the carrier
    function potatoBias(avatar, move) {
        var holder = game.mode.holder, point, target, best, d, i, other;
        if (!holder || !holder.alive) { return 0; }
        point = endPoint(avatar, move, 500);
        if (avatar === holder) {
            best = Infinity;
            for (i = 0; i < game.avatars.items.length; i++) {
                other = game.avatars.items[i];
                if (other !== avatar && other.alive) {
                    d = Math.hypot(other.x - avatar.x, other.y - avatar.y);
                    if (d < best) { best = d; target = other; }
                }
            }
            return target ? -Math.hypot(target.x - point[0], target.y - point[1]) * 25 : 0;
        }
        d = Math.hypot(holder.x - avatar.x, holder.y - avatar.y);
        return d < 30 ? Math.hypot(holder.x - point[0], holder.y - point[1]) * 25 : 0;
    }

    function drive(avatar) {
        var best = 0, bestScore = -Infinity;
        [-1, 0, 1].forEach(function (move) {
            var score = Math.max(clearance(avatar, move, 600), clearance(avatar, move, 1500)) + Math.random() * 40;
            if (game.mode.name === 'potato') { score += potatoBias(avatar, move); }
            if (score > bestScore) { bestScore = score; best = move; }
        });
        avatar.updateAngularVelocity(best);
    }

    function playRound() {
        game.inRound = false;
        game.newRound = function () {};
        game.inRound = true;
        game.started = true;
        game.onRoundNew();
        game.world.activate();
        game.rendered = 0;
        game.mode.onStart();
        game.bonusManager.start();
        game.avatars.items.forEach(function (avatar) { avatar.printManager.start(); });

        var time = 0, step = 1000 / 60, frame = 0;

        while (game.inRound && time < 6 * 60 * 1000) {
            frame++;
            game.avatars.items.forEach(function (avatar, index) { if (avatar.alive && (frame + index) % 4 === 0) { drive(avatar); } });
            game.update(step);
            game.bonusManager.bonuses.items.length < game.bonusManager.bonusCap && Math.random() < step / game.bonusManager.bonusPopingTime && game.bonusManager.spawnRandom();
            time += step;
            tick(step);
        }

        game.bonusManager.stop();
        tick(60000);
        stats.roundTimes.push(Math.round(time / 1000));
        game.mode.onStop();

        if (!quiet) {
            log.push('Round ' + stats.roundTimes.length + ': ' + Math.round(time / 1000) + 's, winner ' + (game.roundWinner ? game.roundWinner.name : 'nobody'));
        }
    }

    for (var r = 0; r < rounds; r++) {
        playRound();
        if (game.mode.isWon() !== null) { break; }
    }

    return {
        mode: room.config.getMode(),
        world: game.planet ? 'planet (radius ' + game.planet.radius.toFixed(1) + ')' : 'flat',
        size: game.size,
        log: log,
        stats: stats,
        ranking: game.sortAvatars(game.avatars.filter(function () { return true; })).items.map(function (a) { return a.name + ' ' + (a.score + a.roundScore); })
    };
})`, context);

const result = run(mode, +players, +rounds, flags.includes('--arcade'), mapFlag ? parseFloat(mapFlag.split('=')[1]) : null, quiet, flags.includes('--v1'), flags.includes('--planet'));
console.log(JSON.stringify(result, null, 2));
process.exit(0);
