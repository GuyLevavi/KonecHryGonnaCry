// Sign-in, stats and ranked matches on the real server code, including attempts to cheat.
// The sign-in tests run the real web server against a made-up provider on localhost.
// Usage: node scripts/test-accounts.js
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync, globSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['src/server/dependencies.js'];
for (const pattern of ['src/shared/**/*.js', 'src/server/*/**/*.js']) {
    for (const f of globSync(pattern, { cwd: root }).sort()) {
        if (!files.includes(f)) { files.push(f); }
    }
}
const quiet = { ...console, info() {}, error() {}, log() {} };
const timers = [];
const ctx = vm.createContext({
    require: createRequire(join(root, 'package.json')), console: quiet, process, Buffer, URL, URLSearchParams, fetch, AbortSignal,
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; },
    clearTimeout, setInterval: () => 0, clearInterval: () => {}
});
vm.runInContext(files.map(f => readFileSync(join(root, f), 'utf8')).join('\n'), ctx);

const plain = (value) => JSON.parse(JSON.stringify(value));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const temp = () => mkdtempSync(join(tmpdir(), 'konec-'));

// ---- Ratings

const duel = (ranking, winner, loser, at) => ranking.apply({
    at, ranked: true, mode: 'classic', seconds: 60,
    players: [{ key: winner, name: winner, place: 1, score: 10 }, { key: loser, name: loser, place: 2, score: 3 }]
});
const total = (ranking) => [...ranking.players.values()].reduce((sum, p) => sum + p.rating, 0);

test('ratings: beating someone equal wins 16 points, beating someone far below wins next to nothing', () => {
    const ranking = new ctx.Ranking(null);
    const [a] = duel(ranking, 'a', 'b', 1000);
    assert.equal(a.after, 1016);
    ranking.players.get('a').rating = 1800;
    ranking.players.get('b').rating = 1000;
    const [c] = duel(ranking, 'a', 'b', 2000);
    assert.ok(c.after - c.before < 0.5);
});

test('ratings: points are never made out of nothing, whatever the size of the match and the ties', () => {
    const ranking = new ctx.Ranking(null);
    for (let m = 0; m < 300; m++) {
        const keys = 'abcdefgh'.split('').sort(() => Math.random() - 0.5).slice(0, 2 + m % 7);
        ranking.apply({ at: m * 1e6, ranked: true, mode: 'classic', players: keys.map(key => ({ key, name: key, place: 1 + Math.floor(Math.random() * 4) })) });
    }
    assert.ok(Math.abs(total(ranking) - 8000) < 1e-6);
});

test('ratings: a match moves at most 32 points, with 2 players or 8', () => {
    for (const count of [2, 4, 8]) {
        const ranking = new ctx.Ranking(null);
        ranking.players.set('p0', { ...ranking.getPlayer('p0'), rating: 1 });
        const changes = ranking.apply({ at: 1, ranked: true, players: Array.from({ length: count }, (_, i) => ({ key: 'p' + i, name: 'x', place: i + 1 })) });
        assert.ok(changes.every(c => Math.abs(c.after - c.before) <= 32.0001));
        assert.ok(changes[0].after > changes[0].before);
    }
});

test('ratings: the better player ends up higher', () => {
    const ranking = new ctx.Ranking(null);
    for (let m = 0; m < 400; m++) {
        const order = [['good', 3], ['fair', 2], ['weak', 1]].map(([key, skill]) => [key, skill + Math.random() * 3]).sort((x, y) => y[1] - x[1]);
        ranking.apply({ at: m * 1e7, ranked: true, players: order.map(([key], i) => ({ key, name: key, place: i + 1 })) });
    }
    assert.deepEqual(ranking.getLeaderboard(true, null).length, 0, 'old matches are off the board');
    const r = (key) => ranking.getPlayer(key).rating;
    assert.ok(r('good') > r('fair') && r('fair') > r('weak'));
});

test('cheat: a friend losing to you all day is worth little', () => {
    const ranking = new ctx.Ranking(null);
    for (let m = 0; m < 1000; m++) { duel(ranking, 'cheat', 'friend', 1000 + m * 60000); }
    const gain = ranking.getPlayer('cheat').rating - 1000;
    assert.ok(gain < 170, 'won ' + gain);
    assert.equal(ranking.getPairWeight('cheat', 'someone else'), 1, 'others still count in full');
});

test('stats survive a restart, a half-written line and garbage', () => {
    const dir = temp();
    const first = new ctx.Ranking(dir);
    const game = (ranked, players) => first.record({ ranked, mode: 'classic', seconds: 30, players });
    game(true, [{ key: 'a', name: 'Ann', place: 1, score: 9, kills: 2 }, { key: 'b', name: 'Bob', place: 2, score: 1, own: 3 }]);
    game(false, [{ key: 'b', name: 'Bob', place: 1 }, { key: 'a', name: 'Ann', place: 2 }, { key: null, name: null, place: 3 }]);
    appendFileSync(join(dir, 'matches.jsonl'), 'garbage\n{"at":123,"pla');
    const second = new ctx.Ranking(dir);
    assert.deepEqual(plain([...second.players]), plain([...first.players]));
    second.record({ ranked: true, mode: 'classic', seconds: 1, players: [{ key: 'a', name: 'Ann', place: 1 }, { key: 'b', name: 'Bob', place: 2 }] });
    assert.equal(new ctx.Ranking(dir).getPlayer('a').ranked.games, 2, 'the match after the broken line is read back');
    rmSync(dir, { recursive: true });
});

test('private stats: rivals, crashes and history. Leaderboards never show an id', () => {
    const ranking = new ctx.Ranking(null);
    for (let i = 0; i < 5; i++) {
        ranking.record({ ranked: true, mode: 'classic', seconds: 60, players: [{ key: 'KEY-A', name: 'Ann', place: 1, kills: 2, walls: 1 }, { key: 'KEY-B', name: 'Bob', place: 2, own: 1 }] });
    }
    ranking.record({ ranked: false, mode: 'potato', seconds: 60, players: [{ key: 'KEY-B', name: 'Bob', place: 1 }, { key: null, name: null, place: 2 }, { key: 'KEY-A', name: 'Ann', place: 3 }] });
    const stats = plain(ranking.getPrivateStats('KEY-A'));
    assert.deepEqual(stats.rivals, [{ name: 'Bob', games: 6, ahead: 5, behind: 1 }]);
    assert.equal(stats.recent.length, 6);
    assert.deepEqual([stats.recent[0].mode, stats.recent[0].place, stats.recent[0].change], ['potato', 3, null]);
    assert.equal(stats.walls, 5);
    assert.equal(stats.seconds, 360);
    const ranked = plain(ranking.getLeaderboard(true, 'KEY-B')), casual = plain(ranking.getLeaderboard(false, null));
    assert.deepEqual(ranked.map(p => [p.name, p.wins, p.me]), [['Ann', 5, false], ['Bob', 0, true]]);
    assert.deepEqual(casual.map(p => [p.name, p.wins, p.rating]), [['Bob', 1, null], ['Ann', 0, null]]);
    assert.ok(!JSON.stringify([ranked, casual, stats]).includes('KEY-'));
});

// ---- Rooms

let nextId = 1;
const connect = (name) => {
    const sent = [];
    const socket = { send: (json) => { for (const e of JSON.parse(json)) { sent.push(e); } }, addEventListener() {}, removeEventListener() {}, ping() {} };
    const client = new ctx.SocketClient(socket, 0, '127.0.0.1');
    client.id = nextId++;
    client.sent = sent;
    client.account = name ? { key: 'key-' + name, name } : null;
    client.token = 'token-' + (name || 'guest' + client.id) + '-0';
    return client;
};
const call = (client, name, data) => { let answer = null; client.emit(name, [data, (r) => { answer = r; }]); return answer; };
const got = (client, name) => client.sent.filter(e => e[0] === name).map(e => e[1]);

const setup = (...names) => {
    const ranking = new ctx.Ranking(null);
    const repository = new ctx.RoomRepository(ranking);
    const rooms = new ctx.RoomsController(repository);
    const enter = (client) => { rooms.attach(client); return call(client, 'room:join', { name: 'r', token: client.token }); };
    const clients = names.map(connect);
    clients.forEach((c, i) => { enter(c); assert.equal(call(c, 'player:add', { name: 'P' + i }).success, true); });
    return { ranking, room: repository.get('r'), rooms, enter, clients };
};
const start = (room, clients) => {
    const game = room.newGame();
    clients.forEach(c => c.emit('ready'));
    game.start();
    return game;
};
const avatarOf = (client) => client.players.getFirst().avatar;
// The last round is over: let the game decide
const finish = (game) => { game.inRound = false; game.stop(); };
const goRanked = (client) => call(client, 'room:config:ranked', { ranked: true });

test('a ranked match is rated, and everyone is told', () => {
    const { ranking, room, clients: [a, b, c] } = setup('Ann', 'Bob', 'Cid');
    assert.equal(goRanked(a).success, true);
    const game = start(room, [a, b, c]);
    avatarOf(a).setScore(25); avatarOf(b).setScore(10); avatarOf(c).setScore(12);
    finish(game);
    assert.equal(room.game, undefined, 'game over');
    const result = got(b, 'ranked:result').pop();
    assert.deepEqual(result.map(r => [r.account.name, r.place]), [['Ann', 1], ['Cid', 2], ['Bob', 3]]);
    assert.deepEqual(result.map(r => r.change), [16, 0, -16]);
    assert.ok(b.sent.findIndex(e => e[0] === 'ranked:result') < b.sent.findIndex(e => e[0] === 'end'), 'before the results screen');
    assert.equal(ranking.getPlayer('key-Ann').rating, 1016);
    assert.ok(!JSON.stringify(b.sent).includes('key-'), 'ids stay on the server');
});

test('ranked rules are fixed, and set even if the host changed them before', () => {
    const { room, clients: [a] } = setup('Ann', 'Bob');
    call(a, 'room:config:max-score', { maxScore: 1 });
    call(a, 'room:config:mode', { mode: 'potato' });
    call(a, 'room:config:variable', { variable: 'mapSize', value: 1 });
    goRanked(a);
    const rules = JSON.stringify(room.config.serialize());
    assert.equal(room.config.getMatchingNightPreset(), 'achtung');
    assert.equal(room.config.maxScore, null);
    for (const [event, data] of [['max-score', { maxScore: 1 }], ['mode', { mode: 'potato' }], ['variable', { variable: 'mapSize', value: 1 }],
        ['bonus', { bonus: 'BonusSelfFlashFast' }], ['arcade', { arcade: true }], ['preset', { preset: 'pure' }], ['experiment', { name: 'jump', enabled: true }]]) {
        assert.equal(!!call(a, 'room:config:' + event, data).success, false, event);
    }
    assert.equal(JSON.stringify(room.config.serialize()), rules);
});

test('ranked takes signed-in people only, one player each. Guests can watch', () => {
    const { room, enter, clients: [a, guest] } = setup('Ann', null);
    assert.match(goRanked(a).error, /guest/);
    guest.emit('room:leave');
    call(a, 'player:add', { name: 'my second player' });
    assert.equal(goRanked(a).success, false, 'second player on the same keyboard');
    call(a, 'player:remove', { player: a.players.getLast().id });
    assert.equal(goRanked(a).success, true);
    const other = connect(null);
    assert.equal(enter(other).success, true, 'a guest can come in');
    assert.match(call(other, 'player:add', { name: 'G' }).error, /sign in/);
    assert.match(call(a, 'player:add', { name: 'again' }).error, /one player per person/);
    const twin = connect('Ann');
    twin.token = 'other-browser-0';
    enter(twin);
    assert.match(call(twin, 'player:add', { name: 'twin' }).error, /one player per person/);
    assert.equal(room.newGame(), null, 'no ranked match alone');
});

test('without sign-in set up there is no ranked play, and nothing else changes', () => {
    const rooms = new ctx.RoomsController(new ctx.RoomRepository());
    const a = connect(null);
    rooms.attach(a);
    call(a, 'room:join', { name: 'r', token: a.token });
    call(a, 'player:add', { name: 'A' });
    assert.match(goRanked(a).error, /none set up/);
    const game = start(rooms.repository.get('r'), [a]);
    assert.equal(game.match, null);
    game.end(true);
});

test('cheat: the host can\'t stop, kick or change anything in a ranked match', () => {
    const { ranking, room, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    const game = start(room, [a, b]);
    assert.equal(call(a, 'room:game:stop', null).success, false);
    assert.equal(call(a, 'room:close', null).success, false);
    assert.equal(call(a, 'player:kick', { player: b.players.getFirst().id }).success, false);
    assert.equal(call(a, 'room:config:ranked', { ranked: false }).success, false);
    assert.equal(room.game, game);
    assert.equal(room.players.count(), 2);
    game.end(true);
    assert.equal(ranking.players.size, 0, 'a match the server had to stop doesn\'t count');
});

test('cheat: leaving a match you are losing is losing it, even with more points', async () => {
    const { ranking, room, clients: [a, b, c] } = setup('Ann', 'Bob', 'Cid');
    goRanked(a);
    ctx.MatchRecord.awayTime = 20;
    const game = start(room, [a, b, c]);
    avatarOf(b).setScore(19); avatarOf(a).setScore(21); avatarOf(c).setScore(2);
    b.onClose();
    await new Promise(r => setTimeout(r, 40));
    assert.equal(room.players.count(), 2, 'given up on');
    finish(game);
    ctx.MatchRecord.awayTime = 60000;
    assert.deepEqual(got(a, 'ranked:result').pop().map(r => r.account.name), ['Ann', 'Cid', 'Bob']);
    assert.deepEqual(got(a, 'end').pop().places, got(a, 'ranked:result').pop().map(r => r.player), 'the results screen shows the same order');
    assert.equal(ranking.getPlayer('key-Bob').rating, 984);
});

test('cheat: pulling the plug just before a crash still gives the others their point', () => {
    const { room, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    const game = start(room, [a, b]);
    b.onClose();
    assert.equal(avatarOf(a).score, 1);
    game.end(true);
});

test('cheat: time away adds up over a match, so nobody can stall it', () => {
    const { room, enter, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    const game = start(room, [a, b]);
    const player = b.players.getFirst();
    assert.equal(room.controller.getHoldTime(player), 60000);
    b.onClose();
    player.heldSince -= 45000;
    const back = connect('Bob');
    enter(back);
    assert.equal(player.held, false);
    assert.ok(room.controller.getHoldTime(player) <= 15000);
    game.end(true);
});

test('cheat: a better player can\'t take over your curve, even with your browser\'s token', () => {
    const { room, enter, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    const game = start(room, [a, b]);
    const player = b.players.getFirst();
    b.onClose();
    for (const name of ['Pro', null]) {
        const other = connect(name);
        other.token = b.token;
        enter(other);
        assert.equal(player.held, true);
        assert.equal(other.players.count(), 0);
        assert.match(call(other, 'player:add', { name: 'late' }).error, name ? /running/ : /sign in/);
    }
    game.end(true);
});

test('the last one standing wins without having to crash', async () => {
    const { room, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    ctx.MatchRecord.awayTime = 10;
    const game = start(room, [a, b]);
    game.warmdownTime = game.warmupTime = 0;
    b.onClose();
    await new Promise(r => setTimeout(r, 200));
    ctx.MatchRecord.awayTime = 60000;
    assert.deepEqual(got(a, 'ranked:result').pop().map(r => [r.account.name, r.change]), [['Ann', 16], ['Bob', -16]]);
});

test('casual games count for the casual stats, with guests in them, and never move a rating', () => {
    const { ranking, room, clients } = setup('Ann', 'Bob', null);
    const game = start(room, clients);
    avatarOf(clients[2]).setScore(30); avatarOf(clients[1]).setScore(10); avatarOf(clients[0]).setScore(5);
    finish(game);
    assert.equal(got(clients[0], 'ranked:result').length, 0);
    assert.equal(ranking.getPlayer('key-Ann').rating, 1000);
    const [match] = ranking.matches;
    assert.deepEqual(plain(match.match.players.map(p => [p.name, p.place])), [[null, 1], ['Bob', 2], ['Ann', 3]]);
    assert.deepEqual(plain(ranking.getLeaderboard(false, null).map(p => [p.name, p.games, p.wins])).sort(), [['Ann', 1, 0], ['Bob', 1, 0]]);
});

test('cheat: beating your own guests doesn\'t count, and neither does a casual game the host stopped', () => {
    const { ranking, room, clients } = setup('Ann', null, null);
    const game = start(room, clients);
    avatarOf(clients[0]).setScore(30);
    finish(game);
    assert.equal(ranking.players.size, 0);
    const second = setup('Ann', 'Bob');
    start(second.room, second.clients);
    call(second.clients[0], 'room:game:stop', null);
    assert.equal(second.ranking.players.size, 0);
});

test('casual: who joins mid-game is counted, kills and crashes are too', () => {
    const { ranking, room, enter, clients: [a, b] } = setup('Ann', 'Bob');
    const game = start(room, [a, b]);
    const c = connect('Cid');
    enter(c);
    call(c, 'player:add', { name: 'C' });
    call(a, 'room:join:answer', { id: got(a, 'join:request').pop().id, accept: true });
    game.kill(avatarOf(b), { data: avatarOf(a), isOld: () => false }, 0);
    game.kill(avatarOf(a), null, 0);
    avatarOf(a).setScore(30);
    finish(game);
    assert.equal(ranking.matches[0].match.players.length, 3);
    const stats = ranking.getPrivateStats('key-Ann');
    assert.deepEqual([stats.casual.kills, stats.walls, stats.others], [1, 1, 0]);
    assert.equal(ranking.getPrivateStats('key-Bob').others, 1);
});

// ---- Found by the 1.6 review

const readyUp = (clients) => clients.forEach(c => call(c, 'room:ready', { player: c.players.getFirst().id }));
const later = (ms) => new Promise(r => setTimeout(r, ms));
// Shorter pauses between rounds, and less time to come back
const quick = async (away, fn) => {
    const { warmupTime, warmdownTime } = ctx.BaseGame.prototype;
    ctx.BaseGame.prototype.warmupTime = ctx.BaseGame.prototype.warmdownTime = 5;
    ctx.MatchRecord.awayTime = away;
    try { await fn(); } finally {
        Object.assign(ctx.BaseGame.prototype, { warmupTime, warmdownTime });
        ctx.MatchRecord.awayTime = 60000;
    }
};

test('a game that ends while someone is away goes back to the lobby, it doesn\'t start another', () => {
    for (const ranked of [true, false]) {
        const { ranking, room, clients: [a, b, c] } = setup('Ann', 'Bob', 'Cid');
        if (ranked) { goRanked(a); }
        readyUp([a, b, c]);
        const game = room.game;
        [a, b, c].forEach(x => x.emit('ready'));
        game.start();
        avatarOf(a).setScore(30);
        c.onClose();
        finish(game);
        assert.equal(room.game, undefined);
        assert.equal(ranking.matches.length, 1);
        assert.deepEqual(plain(room.players.items.map(p => p.ready)), [false, false]);
    }
});

test('one account is in a room once, whatever browser it comes from', () => {
    const { ranking, room, enter, clients: [a, b, c] } = setup('Ann', 'Bob', 'Cid');
    const game = start(room, [a, b, c]);
    const player = a.players.getFirst();
    a.onClose();
    const back = connect('Bob');
    back.token = a.token;
    enter(back);
    assert.equal(player.client, back, 'same browser: the curve is theirs again');
    assert.equal(player.account, null, 'but as a guest');
    avatarOf(b).setScore(30);
    finish(game);
    assert.deepEqual(plain(ranking.matches[0].match.players.map(p => p.name)).sort(), ['Bob', 'Cid', null].sort());
    player.account = b.account;
    assert.match(goRanked(b).error, /twice/);
});

test('signing out mid-game and joining again elsewhere counts once', () => {
    const { ranking, room, enter, clients: [a, b, c] } = setup('Ann', 'Bob', 'Cid');
    const game = start(room, [a, b, c]);
    a.onClose();
    const guest = connect(null);
    guest.token = a.token;
    enter(guest);
    const again = connect('Ann');
    again.token = 'ann-second-browser';
    enter(again);
    call(again, 'player:add', { name: 'Ann2' });
    const request = room.controller.requests.getFirst();
    if (request) { room.controller.answerRequest(request, true); }
    assert.equal(room.players.count(), 4);
    avatarOf(b).setScore(30);
    finish(game);
    assert.equal(ranking.matches[0].match.players.filter(p => p.key === 'key-Ann').length, 1);
});

test('a problem with the stats doesn\'t stop the game from ending', () => {
    const { ranking, room, clients } = setup('Ann', 'Bob');
    goRanked(clients[0]);
    const game = start(room, clients);
    ranking.record = () => { throw new Error('broken'); };
    avatarOf(clients[0]).setScore(30);
    finish(game);
    assert.equal(room.game, undefined);
});

test('casual lets people in mid-game with the host\'s OK, ranked doesn\'t, however they ask', () => {
    for (const ranked of [false, true]) {
        const { room, enter, clients: [a, b] } = setup('Ann', 'Bob');
        if (ranked) { goRanked(a); }
        const game = start(room, [a, b]);
        const late = connect('Cid');
        enter(late);
        const answer = call(late, 'player:add', { name: 'late' });
        assert.equal(answer.success, !ranked);
        if (ranked) { assert.match(answer.error, /running/); }
        call(a, 'join:answer', { id: answer.request, accept: true });
        call(a, 'room:join:answer', { id: answer.request, accept: true });
        assert.equal(game.avatars.count(), ranked ? 2 : 3);
        if (ranked) {
            assert.equal(room.controller.addPlayerToGame(late, 'late', null), null);
            assert.equal(game.avatars.count(), 2);
        }
        assert.equal(call(a, 'player:add', { name: 'second' }).success, false, 'who plays already gets no second curve');
        assert.equal(avatarOf(a).present, true);
        game.end(true);
    }
});

test('cheat: nobody is pulled into a ranked match', () => {
    const { room, clients: [a, b] } = setup('Ann', 'Bob');
    call(b, 'room:ready', { player: b.players.getFirst().id });
    goRanked(a);
    assert.equal(b.players.getFirst().ready, false, 'ready for casual is not ready for ranked');
    assert.deepEqual(got(b, 'player:ready').pop(), { player: b.players.getFirst().id, ready: false });
    a.emit('room:launch');
    assert.equal(room.controller.launching, null);
    readyUp([a]);
    assert.equal(room.game, undefined);
    readyUp([b]);
    assert.ok(room.game);
    room.game.end(true);
});

test('cheat: leaving in the countdown costs the round too', () => {
    const { room, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    const game = room.newGame();
    [a, b].forEach(c => c.emit('ready'));
    assert.ok(!game.frame, 'still counting down');
    b.onClose();
    assert.equal(avatarOf(a).score, 1);
    game.end(true);
});

test('cheat: nobody turns faster than the others', () => {
    const { room, clients: [a, b] } = setup('Ann', 'Bob');
    const game = start(room, [a, b]);
    const avatar = avatarOf(a);
    a.emit('player:move', { avatar: avatar.player.id, move: 1 });
    const normal = avatar.angularVelocity;
    assert.ok(normal);
    a.emit('player:move', { avatar: avatar.player.id, move: 10 });
    assert.equal(avatar.angularVelocity, normal);
    a.emit('player:move', { avatar: avatar.player.id, move: 'x' });
    assert.equal(avatar.angularVelocity, 0);
    game.end(true);
});

test('time away in one game doesn\'t count in the next', () => {
    const { room, clients: [a, b] } = setup('Ann', 'Bob');
    b.players.getFirst().awayTime = 100000;
    goRanked(a);
    const game = start(room, [a, b]);
    assert.equal(room.controller.getHoldTime(b.players.getFirst()), 60000);
    game.end(true);
});

test('cheat: the winner leaving before the results is still the winner', () => quick(60000, async () => {
    const { ranking, room, clients: [a, b] } = setup('Ann', 'Bob');
    goRanked(a);
    const game = start(room, [a, b]);
    avatarOf(a).setScore(30); avatarOf(b).setScore(2);
    game.endRound();
    a.onClose(); b.onClose();
    await later(60);
    assert.equal(room.game, undefined);
    assert.deepEqual(plain(ranking.matches[0].match.players.map(p => p.name)), ['Ann', 'Bob']);
}));

test('cheat: when everyone leaves, the first to go loses. All at once: the score decides', () => quick(80, async () => {
    for (const outage of [false, true]) {
        const { ranking, room, clients: [a, b] } = setup('Ann', 'Bob');
        ctx.MatchRecord.outageTime = outage ? 10000 : 10;
        room.controller.timeToClose = 10;
        goRanked(a);
        start(room, [a, b]);
        avatarOf(b).setScore(8); avatarOf(a).setScore(1);
        b.onClose();
        await later(30);
        a.onClose();
        await later(250);
        ctx.MatchRecord.outageTime = 10000;
        assert.equal(ranking.matches.length, 1);
        assert.deepEqual(plain(ranking.matches[0].match.players.map(p => p.name)), outage ? ['Bob', 'Ann'] : ['Ann', 'Bob']);
    }
}));

test('ranked: everyone drops out and comes back, the match goes on', () => quick(5000, async () => {
    const { ranking, room, enter, clients: [a, b] } = setup('Ann', 'Bob');
    room.controller.timeToClose = 10;
    goRanked(a);
    const game = start(room, [a, b]);
    a.onClose(); b.onClose();
    await later(60);
    assert.equal(room.game, game, 'waits for them');
    const back = ['Ann', 'Bob'].map(connect);
    back.forEach(enter);
    await later(60);
    assert.equal(room.game, game);
    assert.equal(ranking.matches.length, 0);
    assert.equal(game.getAliveAvatars().count(), 2, 'both are playing again');
    game.end(true);
}));

test('someone who leaves while loading doesn\'t block the start', () => {
    const { room, clients: [a, b, c] } = setup('Ann', 'Bob', 'Cid');
    goRanked(a);
    const game = room.newGame();
    a.emit('ready'); b.emit('ready');
    assert.ok(!game.started);
    c.onClose();
    assert.ok(game.started);
    game.end(true);
});

test('Battle Royale: the last one alive gets the win, whatever the score', () => {
    const { ranking, room, clients: [a, b] } = setup('Ann', 'Bob');
    const game = start(room, [a, b]);
    avatarOf(b).setScore(9);
    game.gameWinner = avatarOf(a);
    game.end();
    assert.deepEqual(plain(ranking.matches[0].match.players.map(p => p.name)), ['Ann', 'Bob']);
});

test('a match written in half doesn\'t take the next one with it', () => {
    const dir = temp(), ranking = new ctx.Ranking(dir);
    appendFileSync(join(dir, 'matches.jsonl'), '{"at":123,"pla');
    ranking.torn = true;
    ranking.record({ ranked: true, mode: 'classic', seconds: 1, players: [{ key: 'a', name: 'Ann', place: 1 }, { key: 'b', name: 'Bob', place: 2 }] });
    assert.equal(ranking.torn, false);
    assert.equal(new ctx.Ranking(dir).getPlayer('a').ranked.games, 1);
    rmSync(dir, { recursive: true });
});

// ---- Sign-in

const listen = (handler) => new Promise(done => { const s = http.createServer(handler).listen(0, '127.0.0.1', () => done(s)); });
const read = async (request) => { let body = ''; for await (const chunk of request) { body += chunk; } return new URLSearchParams(body); };
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

// A made-up OpenID Connect provider. `tweak` changes the token it hands out.
const createProvider = async (tweak = {}) => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync(...(tweak.ec ? ['ec', { namedCurve: 'P-256' }] : ['rsa', { modulusLength: 2048 }]));
    const codes = new Map(), seen = {};
    const server = await listen(async (request, response) => {
        const url = new URL(request.url, provider.url);
        const json = (data, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(data)); };
        if (url.pathname.endsWith('openid-configuration')) {
            return json({ issuer: tweak.issuer || provider.url, authorization_endpoint: provider.url + '/login', token_endpoint: provider.url + '/token', jwks_uri: provider.url + '/keys', userinfo_endpoint: provider.url + '/me' });
        }
        if (url.pathname === '/keys') { return json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig' }] }); }
        if (url.pathname === '/me') { return json({ sub: 'person-1', name: 'From userinfo' }); }
        if (url.pathname === '/login') {
            Object.assign(seen, Object.fromEntries(url.searchParams));
            codes.set('code-1', seen);
            response.writeHead(302, { Location: `${seen.redirect_uri}?code=code-1&state=${encodeURIComponent(seen.state)}` });
            return response.end();
        }
        const body = await read(request), login = codes.get(body.get('code'));
        codes.delete(body.get('code'));
        if (!login || request.headers.authorization !== 'Basic ' + Buffer.from('konec:s%26cret').toString('base64') ||
            crypto.createHash('sha256').update(body.get('code_verifier')).digest('base64url') !== login.code_challenge) {
            return json({ error: 'invalid_grant' }, 400);
        }
        const now = Math.floor(Date.now() / 1000);
        const header = { alg: tweak.ec ? 'ES256' : 'RS256', kid: 'k1', ...tweak.header };
        const claims = { iss: provider.url, aud: 'konec', sub: 'person-1', nonce: login.nonce, iat: now, exp: now + 60, name: 'Dana Nová', email: 'dana@example.com', ...tweak.claims };
        const content = b64(header) + '.' + b64(claims);
        const signature = header.alg === 'none' ? '' : header.alg === 'HS256' ?
            crypto.createHmac('sha256', publicKey.export({ type: 'spki', format: 'pem' })).update(content).digest('base64url') :
            crypto.sign('sha256', Buffer.from(content), { key: tweak.otherKey || privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
        json({ access_token: 'access', id_token: content + '.' + signature });
    });
    const provider = { url: 'http://127.0.0.1:' + server.address().port, close: () => server.close(), seen };
    return provider;
};

const secret = crypto.randomBytes(32);

// The real web server, on a free port
const createGame = async (createSso, ranking = new ctx.Ranking(null)) => {
    const probe = await listen(() => {});
    const port = probe.address().port;
    await new Promise(done => probe.close(done));
    const url = 'http://127.0.0.1:' + port;
    const server = new ctx.Server({ port, sso: createSso ? createSso(url) : null, ranking });
    await new Promise(done => server.server.once('listening', done));
    return { url, server, ranking, close: () => { server.server.closeAllConnections(); server.server.close(); } };
};
const oidc = (provider, more) => (url) => new ctx.SingleSignOn({ issuer: provider.url, clientId: 'konec', clientSecret: 's&cret', publicUrl: url, ...more }, secret);

// A browser: keeps cookies per server, follows redirects by hand
const createBrowser = () => {
    const jar = {};
    const go = async (url, options = {}) => {
        const response = await fetch(url, { redirect: 'manual', ...options, headers: { ...options.headers, cookie: Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ') } });
        for (const cookie of response.headers.getSetCookie()) {
            const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/);
            if (value) { jar[name] = value; } else { delete jar[name]; }
            go.cookies.push(cookie);
        }
        return response;
    };
    go.cookies = [];
    go.jar = jar;
    return go;
};
const signIn = async (game, go, returnTo = '/room/a%20b') => {
    const login = await go(game.url + '/auth/login?returnTo=' + encodeURIComponent(returnTo));
    if (login.status !== 302) { return login; }
    const provider = await fetch(login.headers.get('location'), { redirect: 'manual' });
    return go(provider.headers.get('location'));
};
const me = async (game, go) => (await go(game.url + '/auth/me')).json();

test('sign-in: there and back, then the server knows you', async () => {
    const provider = await createProvider(), game = await createGame(oidc(provider)), go = createBrowser();
    assert.deepEqual(await me(game, go), { enabled: true, account: null });
    const back = await signIn(game, go);
    assert.equal(back.status, 302);
    assert.equal(back.headers.get('location'), game.url + '/#/room/a%20b');
    assert.equal(provider.seen.code_challenge_method, 'S256');
    assert.deepEqual(await me(game, go), { enabled: true, account: { name: 'Dana Nová', rating: 1000, games: 0, provisional: true } });
    assert.ok(go.cookies.every(c => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c) || /Expires=Thu, 01 Jan 1970/.test(c)));
    assert.ok(!go.jar.konec_session.includes('Dana') && !Buffer.from(go.jar.konec_session, 'base64url').includes('Dana'), 'the cookie is sealed');
    assert.equal((await go(game.url + '/api/me/stats')).status, 200);
    await go(game.url + '/auth/logout', { method: 'POST' });
    assert.equal((await me(game, go)).account, null);
    game.close(); provider.close();
});

test('sign-in: EC keys work, and a name can come from the user info', async () => {
    const provider = await createProvider({ ec: true, claims: { name: undefined, email: undefined } });
    const game = await createGame(oidc(provider)), go = createBrowser();
    await signIn(game, go);
    assert.equal((await me(game, go)).account.name, 'From userinfo');
    game.close(); provider.close();
});

test('sign-in: the email address is never shown', async () => {
    const provider = await createProvider({ claims: { name: undefined, preferred_username: 'dana@example.com' } });
    const game = await createGame(oidc(provider)), go = createBrowser();
    await signIn(game, go);
    assert.equal((await me(game, go)).account.name, 'dana');
    game.close(); provider.close();
});

const forged = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
for (const [name, tweak] of Object.entries({
    'signed with another key': { otherKey: forged },
    'not signed': { header: { alg: 'none' } },
    'signed with the public key as password': { header: { alg: 'HS256' } },
    'from another issuer': { claims: { iss: 'https://evil.example' } },
    'for another application': { claims: { aud: 'other' } },
    'for another party': { claims: { aud: ['konec', 'other'], azp: 'other' } },
    'expired': { claims: { exp: 1000 } },
    'from another sign-in': { claims: { nonce: 'old' } },
    'without a subject': { claims: { sub: undefined } },
    'from a provider with another name': { issuer: 'https://other.example' }
})) {
    test('sign-in refuses a token ' + name, async () => {
        const provider = await createProvider(tweak), game = await createGame(oidc(provider)), go = createBrowser();
        assert.equal((await signIn(game, go)).status, 502);
        assert.equal((await me(game, go)).account, null);
        game.close(); provider.close();
    });
}

test('sign-in refuses a callback it didn\'t start, changed cookies and pages elsewhere', async () => {
    const provider = await createProvider(), game = await createGame(oidc(provider)), go = createBrowser(), victim = createBrowser();
    assert.equal((await victim(game.url + '/auth/callback?code=code-1&state=x')).status, 502);
    assert.equal((await signIn(game, go, 'https://evil.example/')).headers.get('location'), game.url + '/#/');
    const good = go.jar.konec_session;
    go.jar.konec_session = good.slice(0, 30) + (good[30] === 'A' ? 'B' : 'A') + good.slice(31);
    assert.equal((await me(game, go)).account, null);
    const login = await go(game.url + '/auth/login');
    assert.equal(login.status, 302);
    go.jar.konec_session = go.jar.konec_login;
    assert.equal((await me(game, go)).account, null, 'a login cookie is no session');
    game.close(); provider.close();
});

test('sockets: signed in from our own page, a guest from anyone else\'s', async () => {
    const provider = await createProvider(), game = await createGame(oidc(provider)), go = createBrowser();
    await signIn(game, go);
    const open = (origin, cookie) => new Promise(done => {
        game.server.once('client', client => { done(client.account && client.account.name); request.destroy(); });
        const request = http.request(game.url, { headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': 13, 'Sec-WebSocket-Protocol': 'websocket', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', ...(origin ? { Origin: origin } : {}), Cookie: cookie } });
        request.on('error', () => {});
        request.end();
    });
    const cookie = 'konec_session=' + go.jar.konec_session;
    assert.equal(await open(game.url, cookie), 'Dana Nová');
    assert.equal(await open('https://evil.example', cookie), null);
    assert.equal(await open(game.url, ''), null);
    game.close(); provider.close();
});

test('leaderboards are public, your own stats are not', async () => {
    const provider = await createProvider(), game = await createGame(oidc(provider));
    for (let i = 0; i < 5; i++) { game.ranking.record({ ranked: true, mode: 'classic', seconds: 1, players: [{ key: 'KEY1', name: 'Ann', place: 1 }, { key: 'KEY2', name: 'Bob', place: 2 }] }); }
    const board = await (await fetch(game.url + '/api/leaderboard')).json();
    assert.deepEqual(board.players.map(p => p.name), ['Ann', 'Bob']);
    assert.ok(!JSON.stringify(board).includes('KEY'));
    assert.equal((await (await fetch(game.url + '/api/leaderboard?type=casual')).json()).players.length, 0);
    assert.equal((await fetch(game.url + '/api/me/stats')).status, 401);
    game.close(); provider.close();
});

test('without a provider the pages say so and the game works', async () => {
    const game = await createGame(null, null), go = createBrowser();
    assert.deepEqual(await me(game, go), { enabled: false, account: null });
    assert.deepEqual(await (await go(game.url + '/api/leaderboard')).json(), { players: [] });
    assert.equal((await go(game.url + '/auth/login')).status, 404);
    game.close();
});

test('https: opened by plain http, sign-in moves to the public address once. Cookies are for https only', async () => {
    const provider = await createProvider();
    const game = await createGame(() => new ctx.SingleSignOn({ issuer: provider.url, clientId: 'konec', publicUrl: 'https://game.example/' }, secret)), go = createBrowser();
    const moved = await go(game.url + '/auth/login?returnTo=%2Froom%2Fx');
    assert.equal(moved.headers.get('location'), 'https://game.example/auth/login?moved=1&returnTo=%2Froom%2Fx');
    const login = await go(game.url + '/auth/login?moved=1');
    assert.ok(login.headers.get('location').startsWith(provider.url));
    assert.match(go.cookies.pop(), /Secure/);
    assert.throws(() => new ctx.SingleSignOn({ issuer: 'http://sso.example', clientId: 'x', publicUrl: 'https://game.example' }, secret), /https/);
    game.close(); provider.close();
});

test('OpenShift: the cluster\'s own login, with the pod\'s service account', async () => {
    const dir = temp(), seen = {};
    writeFileSync(join(dir, 'namespace'), 'games');
    writeFileSync(join(dir, 'token'), 'old-token\n');
    const cluster = await listen(async (request, response) => {
        const url = new URL(request.url, 'http://x'), base = 'http://127.0.0.1:' + cluster.address().port;
        const json = (data, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(data)); };
        if (url.pathname === '/.well-known/oauth-authorization-server') { return json({ issuer: base, authorization_endpoint: base + '/oauth/authorize', token_endpoint: base + '/oauth/token' }); }
        if (url.pathname === '/oauth/authorize') {
            Object.assign(seen, Object.fromEntries(url.searchParams));
            response.writeHead(302, { Location: `${seen.redirect_uri}?code=c&state=${seen.state}` });
            return response.end();
        }
        if (url.pathname === '/oauth/token') {
            const body = await read(request);
            seen.secret = body.get('client_secret');
            return body.get('client_id') === seen.client_id && body.get('code') === 'c' ? json({ access_token: 'user-token', token_type: 'Bearer' }) : json({ error: 'unauthorized_client' }, 401);
        }
        return request.headers.authorization === 'Bearer user-token' && url.pathname === '/apis/user.openshift.io/v1/users/~' ?
            json({ kind: 'User', metadata: { name: 'dnova', uid: 'u1' }, fullName: seen.fullName }) : json({ kind: 'Status', code: 403 }, 403);
    });
    const game = await createGame(url => new ctx.SingleSignOnOpenShift({ publicUrl: url, api: 'http://127.0.0.1:' + cluster.address().port, directory: dir }, secret));
    const go = createBrowser();
    writeFileSync(join(dir, 'token'), 'new-token\n');
    await signIn(game, go);
    assert.equal(seen.client_id, 'system:serviceaccount:games:konec-hry');
    assert.equal(seen.scope, 'user:info');
    assert.equal(seen.secret, 'new-token', 'the token OpenShift renewed');
    assert.equal((await me(game, go)).account.name, 'dnova');
    game.close(); cluster.close();
    rmSync(dir, { recursive: true });
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (error) { failed++; console.log('FAIL ' + name + '\n     ' + (error.stack || error)); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
for (const t of timers) { clearTimeout(t); }
process.exit(failed ? 1 : 0);
