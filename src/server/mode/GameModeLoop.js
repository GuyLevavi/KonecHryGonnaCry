/**
 * Loop Royale: every round is three loops of the same map.
 *
 * Loop 1 plays normally while the server records every curve. At the end of
 * a loop the board is wiped, everyone comes back to life at a fresh spawn,
 * and the recordings play again as "past selves" that follow their old path
 * exactly and draw their old trail. A past self only crashes into trails
 * that are newer than it is (from a later loop, or from the live curves): a
 * paradox. Trails from the same loop never kill each other, because that
 * history already happened without a crash.
 *
 * At the end of loop 3 you score 1 point per self of yours still alive
 * (live and past, so up to 3), plus 1 per enemy self (live or past) you killed.
 *
 * @param {Game} game
 */
function GameModeLoop(game)
{
    GameMode.call(this, game);

    this.loop       = 0;
    this.time       = 0;
    this.freeze     = 0;
    this.running    = false;
    this.records    = {};
    this.recording  = {};
    this.selves     = [];
    this.selfId     = 0;
    this.kills      = {};
    this.spawns     = {};
    this.printTimer = 0;
}

GameModeLoop.prototype = Object.create(GameMode.prototype);
GameModeLoop.prototype.constructor = GameModeLoop;

GameModeLoop.prototype.name = 'loop';

/**
 * The mode keeps its own score (see resolveScores)
 *
 * @type {Boolean}
 */
GameModeLoop.prototype.customScore = true;

/**
 * Loops per round
 *
 * @type {Number}
 */
GameModeLoop.prototype.loops = 3;

/**
 * Length of a loop (ms)
 *
 * @type {Number}
 */
GameModeLoop.prototype.loopTime = 20000;

/**
 * Pause at the start of loops 2 and 3: curves can turn but don't move (ms)
 *
 * @type {Number}
 */
GameModeLoop.prototype.freezeTime = 1500;

/**
 * Time after the loop starts before live curves start drawing (ms)
 *
 * @type {Number}
 */
GameModeLoop.prototype.printDelay = 1500;

/**
 * A jump bigger than this between two samples is a teleport, not a trail (map units)
 *
 * @type {Number}
 */
GameModeLoop.prototype.gapDistance = 3;

/**
 * New round: back to loop 1
 */
GameModeLoop.prototype.onRoundNew = function()
{
    this.loop      = 1;
    this.time      = 0;
    this.freeze    = 0;
    this.running   = false;
    this.records   = {};
    this.recording = {};
    this.selves    = [];
    this.kills     = {};
    this.printTimer = 0;

    this.emitLoop();
};

/**
 * Round start (the countdown is over)
 */
GameModeLoop.prototype.onStart = function()
{
    this.running = true;
    this.startRecording();
};

/**
 * Round stop
 */
GameModeLoop.prototype.onStop = function()
{
    this.running = false;
};

/**
 * Can the core end the round (one curve left alive)? Only in the last loop:
 * before that, deaths just wait for the next loop.
 *
 * @return {Boolean}
 */
GameModeLoop.prototype.canEndRound = function()
{
    return false;
};

/**
 * Update
 *
 * @param {Number} step
 */
GameModeLoop.prototype.update = function(step)
{
    if (!this.running || !this.game.inRound) { return; }

    if (this.freeze > 0) {
        this.freeze -= step;
        this.hold();

        if (this.freeze <= 0) {
            this.release();
        }

        return;
    }

    this.time += step;

    if (this.printTimer > 0) {
        this.printTimer -= step;

        if (this.printTimer <= 0) {
            this.startPrinting();
        }
    }

    this.record();
    this.updateSelves();

    if (this.time >= this.loopTime || this.isLoopOver()) {
        this.endLoop();
    }
};

/**
 * Is there nothing left to play for in this loop?
 * True when no live curve is left, or when all the selves still alive belong to one player.
 *
 * @return {Boolean}
 */
GameModeLoop.prototype.isLoopOver = function()
{
    var owners = {}, count = 0, liveCount = 0, avatar, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.alive) {
            liveCount++;
            if (!owners[avatar.id]) { owners[avatar.id] = true; count++; }
        }
    }

    for (i = this.selves.length - 1; i >= 0; i--) {
        if (this.selves[i].alive && !owners[this.selves[i].owner.id]) {
            owners[this.selves[i].owner.id] = true;
            count++;
        }
    }

    return liveCount === 0 || (this.game.avatars.count() > 1 && count <= 1);
};

/**
 * Start a fresh recording for every present curve
 */
GameModeLoop.prototype.startRecording = function()
{
    var avatar, i;

    this.recording = {};

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.present) {
            this.recording[avatar.id] = {owner: avatar, samples: [[0, avatar.x, avatar.y, 0]], end: null};
        }
    }
};

/**
 * Record where every live curve is this frame (time, x, y, printing)
 */
GameModeLoop.prototype.record = function()
{
    var id, record, avatar;

    for (id in this.recording) {
        if (!this.recording.hasOwnProperty(id)) { continue; }

        record = this.recording[id];
        avatar = record.owner;

        if (record.end !== null) { continue; }

        if (!avatar.alive || !avatar.present) {
            record.end = this.time;
            continue;
        }

        record.samples.push([this.time, avatar.x, avatar.y, avatar.printing ? 1 : 0]);
    }
};

/**
 * Move every past self along its recording
 */
GameModeLoop.prototype.updateSelves = function()
{
    var self, i;

    for (i = this.selves.length - 1; i >= 0; i--) {
        self = this.selves[i];

        if (self.alive) {
            this.moveSelf(self);
        }
    }
};

/**
 * Move a past self to where it was at this time in its loop
 *
 * @param {Object} self
 */
GameModeLoop.prototype.moveSelf = function(self)
{
    var samples = self.samples,
        time    = this.time,
        sample, next, ratio, x, y, jump, killer;

    if (!self.owner.player) {
        this.endSelf(self, 'gone', null);
        return;
    }

    while (self.index < samples.length - 1 && samples[self.index + 1][0] <= time) {
        self.index++;
    }

    sample = samples[self.index];
    next   = samples[self.index + 1];

    if (!next) {
        // The recording is over: this self died here last time (or the loop ran out)
        if (self.end !== null && time >= self.end) {
            this.endSelf(self, 'fate', null);
        }
        return;
    }

    ratio = next[0] > sample[0] ? (time - sample[0]) / (next[0] - sample[0]) : 0;
    jump  = this.getDistance(sample[1], sample[2], next[1], next[2]) > this.gapDistance;
    x     = jump ? sample[1] : sample[1] + (next[1] - sample[1]) * ratio;
    y     = jump ? sample[2] : sample[2] + (next[2] - sample[2]) * ratio;

    if (this.getDistance(self.x, self.y, x, y) > this.gapDistance) {
        self.lastX = null;
    }

    self.x        = x;
    self.y        = y;
    self.printing = sample[3] === 1;

    self.probe.x = x;
    self.probe.y = y;

    killer = this.game.world.getBody(self.probe);

    if (killer) {
        this.endSelf(self, 'paradox', killer);
        return;
    }

    if (self.lastX === null || this.getDistance(self.lastX, self.lastY, x, y) >= self.radius) {
        this.mark(self);
    }
};

/**
 * Leave a trail point (when printing) and tell clients where the self is
 *
 * @param {Object} self
 */
GameModeLoop.prototype.mark = function(self)
{
    var print = self.printing && self.lastX !== null;

    if (print) {
        this.game.world.addBody(new LoopBody(self));
    }

    self.lastX = self.x;
    self.lastY = self.y;

    this.game.emit('mode', {type: 'loop:p', id: self.id, x: this.round(self.x), y: this.round(self.y), p: print ? 1 : 0});
};

/**
 * A past self is over
 *
 * @param {Object} self
 * @param {String} why 'paradox', 'fate' or 'gone'
 * @param {Body|null} killer
 */
GameModeLoop.prototype.endSelf = function(self, why, killer)
{
    var by = killer && killer.data && killer.data.id !== undefined ? killer.data : null;

    self.alive = false;

    if (why === 'paradox' && by && by !== self.owner && by.player) {
        this.addKill(by);
    }

    this.game.emit('mode', {
        type: 'loop:end',
        id: self.id,
        why: why,
        by: by ? by.id : null,
        x: this.round(self.x),
        y: this.round(self.y)
    });
};

/**
 * A live curve died: credit the kill
 *
 * @param {Avatar} avatar
 * @param {Body|null} killer
 */
GameModeLoop.prototype.onKill = function(avatar, killer)
{
    var by = killer && killer.data && killer.data.id !== undefined ? killer.data : null;

    if (by && by !== avatar && by.player) {
        this.addKill(by);
    }
};

/**
 * Count a kill for this round
 *
 * @param {Avatar} avatar
 */
GameModeLoop.prototype.addKill = function(avatar)
{
    this.kills[avatar.id] = (this.kills[avatar.id] || 0) + 1;
    avatar.addScore(1);
};

/**
 * End of a loop: start the next one, or end the round after the last
 */
GameModeLoop.prototype.endLoop = function()
{
    var id;

    this.record();

    for (id in this.recording) {
        if (this.recording.hasOwnProperty(id) && this.recording[id].end === null) {
            this.recording[id].end = Infinity;
        }
    }

    this.records[this.loop] = this.recording;

    if (this.loop >= this.loops) {
        this.running = false;
        this.game.endRound();
        return;
    }

    this.loop++;
    this.resetBoard();
};

/**
 * Wipe the board, bring everyone back at a fresh spawn, and start the past selves
 */
GameModeLoop.prototype.resetBoard = function()
{
    var game = this.game,
        avatar, position, gen, records, id, i;

    this.time       = 0;
    this.freeze     = this.freezeTime;
    this.printTimer = 0;
    this.selves     = [];
    this.spawns     = {};

    // Reset curves first: stopping their printing leaves a last trail point, which the wipe removes
    for (i = game.avatars.items.length - 1; i >= 0; i--) {
        if (game.avatars.items[i].present) {
            game.avatars.items[i].clear();
        }
    }

    game.world.clear();
    game.world.activate();
    game.deaths.clear();
    game.emit('clear', {game: game});

    // First, so clients reset their curves before the new positions arrive
    this.emitLoop();

    for (i = game.avatars.items.length - 1; i >= 0; i--) {
        avatar = game.avatars.items[i];

        if (!avatar.present) { continue; }

        position = game.getSpawnPosition(avatar.radius);
        avatar.setPosition(position[0], position[1]);
        avatar.setAngle(game.getSpawnDirection(avatar.x, avatar.y));
        avatar.graceTime = this.freezeTime + 300;
        this.spawns[avatar.id] = [avatar.x, avatar.y];
    }

    for (gen = 1; gen < this.loop; gen++) {
        records = this.records[gen];

        for (id in records) {
            if (records.hasOwnProperty(id) && records[id].owner.present && records[id].samples.length > 1) {
                this.addSelf(records[id], gen);
            }
        }
    }
};

/**
 * During the freeze, curves can turn but stay on their spawn
 */
GameModeLoop.prototype.hold = function()
{
    var avatar, spawn, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];
        spawn  = this.spawns[avatar.id];

        if (spawn && avatar.alive) {
            avatar.setPosition(spawn[0], spawn[1]);
        }
    }
};

/**
 * The freeze is over: curves move and the past plays again
 */
GameModeLoop.prototype.release = function()
{
    this.spawns     = {};
    this.printTimer = this.printDelay;
    this.startRecording();
    this.emitLoop();
};

/**
 * Live curves start drawing
 */
GameModeLoop.prototype.startPrinting = function()
{
    for (var avatar, i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.present && avatar.alive) {
            avatar.printManager.start();
        }
    }
};

/**
 * Add a past self from a recording
 *
 * @param {Object} record
 * @param {Number} gen The loop it was recorded in
 */
GameModeLoop.prototype.addSelf = function(record, gen)
{
    var start = record.samples[0],
        self  = {
            id: ++this.selfId,
            owner: record.owner,
            gen: gen,
            samples: record.samples,
            end: record.end,
            index: 0,
            x: start[1],
            y: start[2],
            lastX: null,
            lastY: null,
            radius: record.owner.radius,
            printing: false,
            alive: true
        };

    self.probe = new LoopProbe(self);
    this.selves.push(self);

    this.game.emit('mode', {type: 'loop:self', id: self.id, owner: record.owner.id, gen: gen, x: this.round(self.x), y: this.round(self.y)});

    return self;
};

/**
 * Tell clients which loop this is
 */
GameModeLoop.prototype.emitLoop = function()
{
    this.game.emit('mode', this.getState());
};

/**
 * Round scores: 1 point per self still alive. Kills were already counted.
 *
 * @return {Avatar|null} The round winner (best this round, if alone at the top)
 */
GameModeLoop.prototype.resolveScores = function()
{
    var alive = {}, best = null, tie = false, avatar, points, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.alive) {
            alive[avatar.id] = (alive[avatar.id] || 0) + 1;
        }
    }

    for (i = this.selves.length - 1; i >= 0; i--) {
        if (this.selves[i].alive && this.selves[i].owner.present) {
            alive[this.selves[i].owner.id] = (alive[this.selves[i].owner.id] || 0) + 1;
        }
    }

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];
        points = alive[avatar.id] || 0;

        if (points) {
            avatar.addScore(points);
        }

        if (avatar.present && avatar.roundScore > 0) {
            if (!best || avatar.roundScore > best.roundScore) {
                best = avatar;
                tie  = false;
            } else if (avatar.roundScore === best.roundScore) {
                tie = true;
            }
        }
    }

    return tie ? null : best;
};

/**
 * State for clients (and spectators joining)
 *
 * @return {Object}
 */
GameModeLoop.prototype.getState = function()
{
    return {
        type: 'loop',
        loop: this.loop,
        loops: this.loops,
        length: this.loopTime,
        time: Math.round(this.time),
        freeze: Math.max(0, Math.round(this.freeze))
    };
};

/**
 * Round a coordinate for the network
 *
 * @param {Number} value
 *
 * @return {Number}
 */
GameModeLoop.prototype.round = function(value)
{
    return Math.round(value * 100) / 100;
};

/**
 * A trail point of a past self. Kills like a trail point of its owner.
 *
 * @param {Object} self
 */
function LoopBody(self)
{
    Body.call(this, self.x, self.y, self.radius, self.owner);

    this.gen = self.gen;
}

LoopBody.prototype = Object.create(Body.prototype);
LoopBody.prototype.constructor = LoopBody;

LoopBody.prototype.killReason = 'loop';

/**
 * Past selves of the same loop never crash into each other: that history already happened
 *
 * @param {Body} body
 *
 * @return {Boolean}
 */
LoopBody.prototype.match = function(body)
{
    return !(body instanceof LoopProbe && body.gen === this.gen);
};

/**
 * Past trails count as old trails
 *
 * @return {Boolean}
 */
LoopBody.prototype.isOld = function()
{
    return true;
};

/**
 * The head of a past self, used to test crashes
 *
 * @param {Object} self
 */
function LoopProbe(self)
{
    Body.call(this, self.x, self.y, self.radius, self.owner);

    this.gen = self.gen;
}

LoopProbe.prototype = Object.create(Body.prototype);
LoopProbe.prototype.constructor = LoopProbe;
