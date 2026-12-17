// Room flows on the real server code: room links, reconnecting, joining a game in progress, host stop.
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
const call = (client, name, data) => { let answer = null; client.emit(name, [data, (r) => { answer = r; }]); return answer; };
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
    assert.deepEqual(got(b, 'end').pop(), { stopped: true });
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

let failed = 0;
for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (error) { failed++; console.log('FAIL ' + name + '\n     ' + (error.stack || error)); }
}
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
for (const t of timers) { clearTimeout(t); }
process.exit(failed ? 1 : 0);
