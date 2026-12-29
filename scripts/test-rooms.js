// Room flows on the real server code: room links, reconnecting, joining a game in progress, host stop,
// closing a room, player limit, passwords and the idle timeout.
// Usage: node scripts/test-rooms.js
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
const timers = [];
const ctx = vm.createContext({
    require: createRequire(join(root, 'bin', 'x.cjs')), console, process,
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; },
    clearTimeout, setInterval: () => 0, clearInterval: () => {}
});
vm.runInContext(files.map(f => readFileSync(join(root, f), 'utf8')).join('\n'), ctx);

let nextId = 1;
// A server-side client on a fake socket: records what the server sends it
const connect = (token) => {
    const sent = [];
    const socket = { send: (json) => { for (const e of JSON.parse(json)) { sent.push(e); } }, addEventListener() {}, removeEventListener() {}, ping() {} };
    const client = new ctx.SocketClient(socket, 0, '127.0.0.1');
    client.id = nextId++;
    client.sent = sent;
    client.token = token;
    return client;
};
const call = (client, name, data) => { let answer = null; client.emit(name, [data, (r) => { answer = JSON.parse(JSON.stringify(r)); }]); return answer; };
const got = (client, name) => client.sent.filter(e => e[0] === name).map(e => e[1]);

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const setup = () => {
    const repository = new ctx.RoomRepository();
    const rooms = new ctx.RoomsController(repository);
    const join = (client, name, password) => { rooms.attach(client); return call(client, 'room:join', { name, password, token: client.token }); };
    return { repository, rooms, join };
};

// Start a game with the given clients (each already has a player) and run its first round
const startGame = (room, clients) => {
    const game = room.newGame();
    for (const c of clients) { c.emit('ready'); }
    assert.ok(game.started, 'first round started');
    return game;
};

test('a room link opens the room even when nobody created it, and creating a taken name goes to that room', () => {
    const { repository, rooms, join } = setup();
    const a = connect('tokenAAAA1');
    const result = join(a, 'party');
    assert.equal(result.success, true);
    assert.ok(repository.get('party'));
    const b = connect('tokenBBBB1');
    rooms.attach(b);
    const created = call(b, 'room:create', { name: 'party' });
    assert.equal(created.success, true);
    assert.equal(created.room.name, 'party');
    assert.equal(repository.rooms.count(), 1);
});

test('leaving during a game holds your curve and score, coming back gives them back', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA2'), b = connect('tokenBBBB2'), c = connect('tokenCCCC2');
    join(a, 'r'); join(b, 'r'); join(c, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' }); call(c, 'player:add', { name: 'C' });
    const room = repository.get('r');
    const game = startGame(room, [a, b, c]);
    const bPlayer = room.players.match(function () { return this.name === 'B'; });
    bPlayer.avatar.setScore(4);

    b.onClose();
    assert.equal(bPlayer.held, true);
    assert.ok(room.players.exists(bPlayer), 'player stays in the room');
    assert.equal(bPlayer.avatar.present, false, 'curve sits out');
    assert.equal(game.isWon(), null, 'game goes on');
    assert.ok(got(a, 'player:held').length, 'others see them reconnecting');

    const b2 = connect('tokenBBBB2');
    const result = join(b2, 'r');
    assert.equal(result.success, true);
    assert.equal(bPlayer.held, false);
    assert.equal(bPlayer.client, b2);
    assert.ok(b2.players.exists(bPlayer));
    assert.equal(bPlayer.avatar.present, true);
    assert.equal(bPlayer.avatar.score, 4, 'score kept');
    assert.deepEqual(got(a, 'player:client').pop(), { player: bPlayer.id, client: b2.id });
    assert.ok(got(a, 'game:return').length);
    assert.ok(got(b2, 'room:game:start').length, 'sent straight to the game');
    game.end(true);
});

test('with only one player left, the game waits for the one who lost the connection', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA3'), b = connect('tokenBBBB3');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    const game = startGame(room, [a, b]);
    b.onClose();
    assert.equal(game.isWon(), null);
    room.controller.removePlayer(room.controller.held.getFirst());
    assert.ok(game.isWon(), 'once they are gone for good the last one wins');
    game.end(true);
});

test('a held player is let go after the hold time', async () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA4'), b = connect('tokenBBBB4');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    room.controller.holdTime = 20;
    const game = startGame(room, [a, b]);
    b.onClose();
    assert.equal(room.players.count(), 2);
    await new Promise(r => setTimeout(r, 60));
    assert.equal(room.players.count(), 1);
    assert.equal(room.controller.held.count(), 0);
    game.end(true);
});

test('a private room lets you back in without the password when it holds your players', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA5'), b = connect('tokenBBBB5');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    call(a, 'room:config:open', { open: false });
    const game = startGame(room, [a, b]);
    b.onClose();
    assert.equal(join(connect('strangerX1'), 'r').success, false, 'strangers still need it');
    assert.equal(join(connect('tokenBBBB5'), 'r').success, true);
    game.end(true);
});

test('joining a game in progress: the host lets you in and you play from the next round', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA6'), b = connect('tokenBBBB6'), c = connect('tokenCCCC6');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    const game = startGame(room, [a, b]);
    join(c, 'r');
    const asked = call(c, 'player:add', { name: 'C', color: '#FF0000' });
    assert.deepEqual([asked.success, asked.pending], [true, true]);
    assert.equal(room.players.count(), 2, 'not in yet');
    const request = got(a, 'join:request').pop();
    assert.equal(request.name, 'C');
    assert.equal(got(b, 'join:request').length, 0, 'only the host is asked');

    assert.notEqual((call(b, 'room:join:answer', { id: request.id, accept: true }) || {}).success, true, 'only the host decides');
    assert.equal(call(a, 'room:join:answer', { id: request.id, accept: true }).success, true);
    assert.equal(room.players.count(), 3);
    assert.equal(game.avatars.count(), 3);
    const cAvatar = c.players.getFirst().avatar;
    assert.equal(cAvatar.alive, false, 'sits out the current round');
    assert.equal(got(c, 'join:answer').pop().accepted, true);
    assert.ok(got(b, 'game:join').length);

    game.endRound(); game.onRoundNew();
    assert.equal(cAvatar.alive, true, 'plays the next round');
    assert.equal(cAvatar.spawned, true);

    // C's keys reach the game
    const before = cAvatar.angularVelocity;
    c.emit('player:move', { avatar: cAvatar.id, move: 1 });
    assert.notEqual(cAvatar.angularVelocity, before);
    game.end(true);
});

test('the host can say no', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA7'), c = connect('tokenCCCC7');
    join(a, 'r');
    call(a, 'player:add', { name: 'A' });
    const room = repository.get('r');
    const game = startGame(room, [a]);
    join(c, 'r');
    call(c, 'player:add', { name: 'C' });
    const request = got(a, 'join:request').pop();
    call(a, 'room:join:answer', { id: request.id, accept: false });
    assert.equal(room.players.count(), 1);
    assert.equal(got(c, 'join:answer').pop().accepted, false);
    game.end(true);
});

test('the host stops the game: everyone is back in the room, and only the host can', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA8'), b = connect('tokenBBBB8');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    const game = startGame(room, [a, b]);
    assert.notEqual((call(b, 'room:game:stop', null) || {}).success, true);
    assert.ok(room.game);
    assert.equal(call(a, 'room:game:stop', null).success, true);
    assert.equal(room.game, undefined);
    assert.equal(game.ended, true);
    assert.deepEqual(got(b, 'end').pop(), { stopped: true, places: [] });
    assert.equal(room.players.count(), 2, 'everyone still in the room');
    assert.equal(room.players.filter(function () { return this.ready; }).count(), 0);
    // A new game can start right away
    assert.ok(room.newGame());
    room.game.end(true);
});

test('the host can stop a game that is still loading', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA9'), b = connect('tokenBBBB9');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    room.newGame();
    a.emit('ready');
    assert.equal(call(a, 'room:game:stop', null).success, true);
    assert.equal(room.game, undefined);
});

test('leaving the lobby and coming back gives you your players back', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA10'), c = connect('tokenCCCC10');
    join(a, 'r'); join(c, 'r');
    call(a, 'player:add', { name: 'A' });
    call(c, 'player:add', { name: 'C', color: '#FF0000' }); call(c, 'player:add', { name: 'C2' });
    const room = repository.get('r');
    c.emit('room:leave');
    assert.equal(room.players.count(), 1);
    const back = connect('tokenCCCC10');
    const result = join(back, 'r');
    assert.equal(back.players.count(), 2);
    assert.deepEqual([...result.room.players.filter(p => p.client === back.id).map(p => p.name)].sort(), ['C', 'C2']);
});

test('players held when the game ends are remembered for the lobby', () => {
    const { repository, join } = setup();
    const a = connect('tokenAAAA11'), b = connect('tokenBBBB11');
    join(a, 'r'); join(b, 'r');
    call(a, 'player:add', { name: 'A' }); call(b, 'player:add', { name: 'B' });
    const room = repository.get('r');
    startGame(room, [a, b]);
    b.onClose();
    call(a, 'room:game:stop', null);
    assert.equal(room.players.count(), 1);
    const back = connect('tokenBBBB11');
    join(back, 'r');
    assert.equal(back.players.getFirst().name, 'B');
});

// A room with players named after the clients' order; the first one is the host
const party = (tag, count) => {
    const { repository, rooms, join } = setup();
    const clients = [];
    for (let i = 0; i < count; i++) {
        const c = connect('token' + tag + 'XX' + i);
        join(c, 'r');
        assert.equal(call(c, 'player:add', { name: 'P' + i }).success, true);
        clients.push(c);
    }
    return { repository, rooms, join, clients, room: repository.get('r') };
};
const wait = (ms) => new Promise(r => setTimeout(r, ms));

test('the host closes the room: everyone is sent home, and only the host can', () => {
    const { repository, room, join, clients: [a, b, c] } = party('close', 3);
    // The two others are ready: the host leaving must not start a game while closing
    call(b, 'room:ready', { player: b.players.getFirst().id });
    call(c, 'room:ready', { player: c.players.getFirst().id });
    assert.notEqual((call(b, 'room:close', null) || {}).success, true);
    assert.ok(repository.get('r'));
    assert.equal(call(a, 'room:close', null).success, true);
    assert.ok(!repository.get('r'));
    assert.equal(room.game, undefined);
    assert.equal(room.controller.clients.count(), 0);
    assert.deepEqual(got(b, 'room:closed'), [{ name: 'r', reason: 'host', by: a.id }]);
    // They can go on to another room, and the link opens a new one
    assert.equal(join(b, 'r').success, true);
    assert.notEqual(repository.get('r'), room);
    assert.equal(repository.get('r').players.count(), 0);
});

test('closing the room during a game ends it, and tells browsers to leave before the game end', () => {
    const { repository, room, clients: [a, b] } = party('closeg', 2);
    const game = startGame(room, [a, b]);
    call(a, 'room:close', null);
    assert.equal(game.ended, true);
    assert.ok(!repository.get('r'));
    const names = b.sent.map(e => e[0]);
    assert.ok(names.indexOf('room:closed') < names.indexOf('end'));
});

test('a launch countdown does not start a game in a closed room', async () => {
    const { room, clients: [a] } = party('launch', 1);
    room.launchTime = 10;
    a.emit('room:launch');
    call(a, 'room:close', null);
    await wait(40);
    assert.equal(room.game, undefined);
});

test('player limit: no more players once full, watching stays possible, and a freed spot can be taken', () => {
    const { repository, room, join, clients: [a, b] } = party('limit', 2);
    assert.notEqual((call(b, 'room:config:max-players', { maxPlayers: 9 }) || {}).success, true, 'only the host');
    assert.deepEqual(call(a, 'room:config:max-players', { maxPlayers: 2 }), { success: true, maxPlayers: 2 });
    assert.deepEqual(got(b, 'room:max-players').pop(), { name: 'r', maxPlayers: 2 }, 'the room list knows');
    const c = connect('tokenlimitC');
    assert.equal(join(c, 'r').success, true);
    const refused = call(c, 'player:add', { name: 'C' });
    assert.deepEqual([refused.success, refused.full], [false, true]);
    assert.equal(call(a, 'player:add', { name: 'A2' }).success, false, 'local players count');
    assert.equal(call(a, 'room:config:max-players', { maxPlayers: 1 }).maxPlayers, 1);
    assert.equal(room.players.count(), 2, 'nobody is thrown out');
    call(a, 'room:config:max-players', { maxPlayers: 2 });
    call(b, 'player:remove', { player: b.players.getFirst().id });
    assert.equal(call(c, 'player:add', { name: 'C' }).success, true);
    for (const none of [null, 0, '', 'x', -3]) {
        assert.equal(call(a, 'room:config:max-players', { maxPlayers: none }).maxPlayers, null);
    }
    assert.equal(repository.get('r').serialize(false).maxPlayers, null);
});

test('player limit during a game: no join requests when full, and a place held for someone reconnecting is kept', () => {
    const { room, join, clients: [a, b] } = party('limitg', 2);
    call(a, 'room:config:max-players', { maxPlayers: 3 });
    const game = startGame(room, [a, b]);
    const c = connect('tokenlimitgC'), d = connect('tokenlimitgD');
    join(c, 'r'); join(d, 'r');
    assert.equal(call(c, 'player:add', { name: 'C' }).pending, true);
    assert.equal(call(d, 'player:add', { name: 'D' }).pending, true);
    for (const r of got(a, 'join:request').slice()) { call(a, 'room:join:answer', { id: r.id, accept: true }); }
    assert.equal(room.players.count(), 3);
    assert.match(got(d, 'join:answer').pop().error, /full/);
    b.onClose();
    assert.equal(call(d, 'player:add', { name: 'D' }).full, true);
    const back = connect(b.token);
    join(back, 'r');
    assert.equal(back.players.count(), 1);
    game.end(true);
});

test('the host picks the password; an invalid one becomes random; others need it', () => {
    const { room, join, clients: [a, b] } = party('pass', 2);
    assert.notEqual((call(b, 'room:config:open', { open: false, password: 'mine' }) || {}).success, true);
    assert.deepEqual(call(a, 'room:config:open', { open: false, password: '  gonna cry ' }), { success: true, open: false, password: 'gonna cry' });
    for (const wrong of [undefined, null, '', 'nope', true, {}]) {
        const result = join(connect('strangerP1'), 'r', wrong);
        assert.deepEqual([result.success, result.password], [false, true]);
    }
    assert.equal(join(connect('strangerP2'), 'r', 'gonna cry').success, true);
    assert.equal(call(a, 'room:config:open', { open: false, password: 'x'.repeat(50) }).password.length, 20);
    call(a, 'room:config:open', { open: true });
    assert.equal(room.config.password, null);
    assert.match(call(a, 'room:config:open', { open: false, password: '   ' }).password, /^[1-9]{4}$/);
    // The list hears that the room is private, never the password
    assert.ok(got(b, 'room:config:open').filter(e => e.name).every(e => !('password' in e)));
    assert.ok(!('password' in room.serialize(false)));
});

test('the invite link of a private room that closed opens it again with the same password', () => {
    const { repository, join } = setup();
    assert.equal(join(connect('tokenREOPEN1'), 'r', 'secret').success, true);
    assert.deepEqual([repository.get('r').config.open, repository.get('r').config.password], [false, 'secret']);
    assert.equal(join(connect('tokenREOPEN2'), 'r').success, false);
});

test('the room closes when every player is away, after a warning; a watcher does not keep it open', async () => {
    const { repository, room, join, clients: [a, b] } = party('idle', 2);
    room.controller.idleTime = 60; room.controller.idleWarning = 30;
    const watcher = connect('tokenidleW');
    join(watcher, 'r');
    a.emit('activity', false);
    await wait(100);
    assert.ok(repository.get('r'), 'one player is still here');
    b.emit('activity', false);
    await wait(45);
    assert.equal(got(a, 'room:idle').pop().closesIn, 30, 'warned');
    assert.ok(repository.get('r'));
    await wait(60);
    assert.ok(!repository.get('r'));
    assert.equal(got(watcher, 'room:closed').pop().reason, 'idle');
});

test('coming back cancels the idle countdown, also in a game', async () => {
    const { repository, room, clients: [a, b] } = party('back', 2);
    room.controller.idleTime = 60; room.controller.idleWarning = 30;
    const game = startGame(room, [a, b]);
    a.emit('activity', false); b.emit('activity', false);
    await wait(45);
    b.emit('activity', true);
    assert.equal(got(a, 'room:idle').pop().closesIn, null);
    await wait(80);
    assert.ok(repository.get('r'));
    b.emit('activity', false);
    await wait(100);
    assert.ok(!repository.get('r'));
    assert.equal(game.ended, true);
});

test('idle timeout 0 never closes a room', async () => {
    const { repository, room, clients: [a] } = party('never', 1);
    room.controller.idleTime = 0;
    a.emit('activity', false);
    await wait(30);
    assert.ok(repository.get('r'));
});

test('whatever a browser sends, the server goes on', () => {
    const { repository, room, clients: [a, b] } = party('junk', 2);
    const error = ctx.console.error;
    ctx.console.error = () => {};
    try {
        for (const message of ['{', 'null', '5', '[null]', '[["player:add"]]', '[["room:config:max-players"]]', '[["room:config:ranked",{}]]',
            '[["room:color",null,1]]', '[["player:move"]]', '[["whoami"]]', '[["close"]]', '[["error","x"]]', '[["players:clear"]]',
            '[["room:config:max-players",{"maxPlayers":{"toString":1}},1]]']) {
            a.onMessage({ data: message });
        }
    } finally { ctx.console.error = error; }
    assert.equal(repository.get('r'), room);
    assert.equal(room.players.count(), 2, 'still in, with their player');
    assert.ok(room.controller.clients.exists(a));
    assert.ok(room.controller.clients.exists(b));
});

test('entering another room leaves the first one', () => {
    const { repository, join, clients: [a, b] } = party('two', 2);
    const first = repository.get('r');
    const game = startGame(first, [a, b]);
    assert.equal(join(a, 'other').success, true);
    assert.ok(!first.controller.clients.exists(a));
    assert.ok(repository.get('other').controller.clients.exists(a));
    a.onClose();
    game.end(true);
});

test('a room name never breaks its own link', () => {
    const { repository, join } = setup();
    assert.equal(join(connect('tokenNAME1'), '24/7 100% fun').room.name, '24-7 100 fun');
    assert.ok(repository.get('24-7 100 fun'));
});

test('a countdown with nobody left to play is called off', () => {
    const { room, clients: [a] } = party('alone', 1);
    a.emit('room:launch');
    call(a, 'player:remove', { player: a.players.getFirst().id });
    room.controller.launch();
    assert.ok(!room.game);
    assert.ok(got(a, 'room:launch:cancel').length);
});

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (error) { failed++; console.log('FAIL ' + name + '\n     ' + (error.stack || error)); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
for (const t of timers) { clearTimeout(t); }
process.exit(failed ? 1 : 0);
