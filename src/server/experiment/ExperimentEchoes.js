/**
 * Time Echoes: every few seconds each living curve's timeline splits.
 * An echo branches off from where the curve is now and replays the steering
 * that curve did over the last few seconds. Echoes are ghosts (they pass
 * through trails) but their own trail kills everyone, their owner included.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentEchoes(manager)
{
    Experiment.call(this, manager);

    this.history = {};
    this.echoes  = [];
    this.echoId  = 0;
    this.timer   = 0;
    this.warned  = false;
}

ExperimentEchoes.prototype = Object.create(Experiment.prototype);
ExperimentEchoes.prototype.constructor = ExperimentEchoes;

ExperimentEchoes.prototype.name = 'echoes';

/**
 * How much steering an echo replays (ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.memory = 5000;

/**
 * Time between splits (ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.interval = 11000;

/**
 * Time before the first split (ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.firstSplit = 8000;

/**
 * Time before the first split on maps smaller than x1.2 (ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.firstSplitSmall = 12000;

/**
 * Length of an echo's hole: the same as the owner's holes, so the room's "Hole size" applies
 *
 * @param {Object} echo
 *
 * @return {Number}
 */
ExperimentEchoes.prototype.getHoleLength = function(echo)
{
    var printManager = echo.owner.printManager;

    return printManager.holeDistance * printManager.holeFactor * (0.8 + Math.random() * 0.5);
};

/**
 * Warning before a split (ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.warning = 1500;

/**
 * Angle between the curve and its echo when the timeline splits (radians)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.forkAngle = 0.6;

/**
 * Time an echo flies before it starts drawing (ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.ghostStart = 500;

/**
 * Fastest turn an echo will replay (radians per ms)
 *
 * @type {Number}
 */
ExperimentEchoes.prototype.maxTurn = 0.012;

/**
 * New round
 */
ExperimentEchoes.prototype.onRoundNew = function()
{
    this.history       = {};
    this.echoes.length = 0;
    this.warned        = false;
};

/**
 * Round start
 */
ExperimentEchoes.prototype.onStart = function()
{
    // Small maps fill up fast: give them a bit longer before the first split
    var config = this.game.room ? this.game.room.config : null;

    this.timer  = config && config.getMapSizeFactor() < 1.2 ? this.firstSplitSmall : this.firstSplit;
    this.warned = false;
};

/**
 * Update
 *
 * @param {Number} step
 */
ExperimentEchoes.prototype.update = function(step)
{
    this.record(step);
    this.updateEchoes(step);

    this.timer -= step;

    if (!this.warned && this.timer <= this.warning) {
        this.warned = true;
        this.emit({type: 'echo:warn', delay: Math.max(0, Math.round(this.timer))});
    }

    if (this.timer <= 0) {
        this.split();
        this.timer  = this.interval;
        this.warned = false;
    }
};

/**
 * Remember how every living curve steered this frame
 *
 * @param {Number} step
 */
ExperimentEchoes.prototype.record = function(step)
{
    var avatar, entry, delta, total, i;

    if (!(step > 0)) { return; }

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (!avatar.alive) { continue; }

        entry = this.history[avatar.id];

        if (!entry) {
            entry = this.history[avatar.id] = {angle: avatar.angle, frames: [], total: 0};
        }

        delta = avatar.angle - entry.angle;
        entry.angle = avatar.angle;
        entry.frames.push([step, Math.max(-this.maxTurn, Math.min(this.maxTurn, delta / step))]);
        entry.total += step;

        total = entry.total;

        while (entry.frames.length && total - entry.frames[0][0] >= this.memory) {
            total -= entry.frames.shift()[0];
        }

        entry.total = total;
    }
};

/**
 * Split every living curve's timeline
 */
ExperimentEchoes.prototype.split = function()
{
    var avatar, entry, side, echo, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];
        entry  = this.history[avatar.id];

        if (!avatar.alive || !entry || entry.total < 1000) { continue; }

        side = Math.random() < 0.5 ? -1 : 1;
        echo = {
            id: ++this.echoId,
            owner: avatar,
            x: avatar.x,
            y: avatar.y,
            angle: avatar.angle + side * this.forkAngle,
            velocity: avatar.velocity / 1000,
            radius: avatar.radius,
            frames: entry.frames.slice(0),
            frame: 0,
            frameTime: 0,
            age: 0,
            printing: false,
            printLeft: this.ghostStart * avatar.velocity / 1000,
            lastX: avatar.x,
            lastY: avatar.y,
            bodyCount: 0
        };

        this.echoes.push(echo);
        this.emit({type: 'echo', id: echo.id, owner: avatar.id, x: this.round(echo.x), y: this.round(echo.y), life: Math.round(entry.total)});
    }
};

/**
 * Move every echo along its replayed steering
 *
 * @param {Number} step
 */
ExperimentEchoes.prototype.updateEchoes = function(step)
{
    var size = this.game.world.size,
        echo, frame, moved, teleported, i;

    for (i = this.echoes.length - 1; i >= 0; i--) {
        echo  = this.echoes[i];
        frame = echo.frames[echo.frame];

        if (!frame || !echo.owner.player) {
            this.end(i, echo);
            continue;
        }

        echo.angle += frame[1] * step;
        echo.frameTime += step;

        while (echo.frames[echo.frame] && echo.frameTime >= echo.frames[echo.frame][0]) {
            echo.frameTime -= echo.frames[echo.frame][0];
            echo.frame++;
        }

        echo.x += Math.cos(echo.angle) * echo.velocity * step;
        echo.y += Math.sin(echo.angle) * echo.velocity * step;
        echo.age += step;

        if (echo.x < 0 || echo.y < 0 || echo.x > size || echo.y > size) {
            if (this.game.borderless) {
                echo.x = (echo.x + size) % size;
                echo.y = (echo.y + size) % size;
                this.mark(echo, true);
            } else {
                this.end(i, echo);
            }
            continue;
        }

        teleported = this.manager.portal(echo, echo.radius);

        if (teleported) {
            this.mark(echo, true);
            continue;
        }

        moved = this.manager.getDistance(echo.lastX, echo.lastY, echo.x, echo.y);

        if (moved >= echo.radius) {
            echo.printLeft -= moved;

            if (echo.printLeft <= 0) {
                echo.printing  = !echo.printing;
                echo.printLeft = echo.printing ? 45 + Math.random() * 30 : this.getHoleLength(echo);

                // "No holes" in the room: echoes don't get any either
                if (!echo.printing && !(echo.printLeft > 0)) {
                    echo.printing  = true;
                    echo.printLeft = 45 + Math.random() * 30;
                }
            }

            this.mark(echo, false);
        }
    }
};

/**
 * Leave a point: a lethal body when printing, and tell clients where the echo is
 *
 * @param {Object} echo
 * @param {Boolean} gap Did it jump (wall wrap, portal)?
 */
ExperimentEchoes.prototype.mark = function(echo, gap)
{
    echo.lastX = echo.x;
    echo.lastY = echo.y;

    if (echo.printing && !gap) {
        this.game.world.addBody(new EchoBody(echo.x, echo.y, echo.radius, echo.owner));
    }

    this.emit({type: 'echo:p', id: echo.id, x: this.round(echo.x), y: this.round(echo.y), p: echo.printing && !gap ? 1 : 0});
};

/**
 * Remove an echo
 *
 * @param {Number} index
 * @param {Object} echo
 */
ExperimentEchoes.prototype.end = function(index, echo)
{
    this.echoes.splice(index, 1);
    this.emit({type: 'echo:end', id: echo.id});
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentEchoes.prototype.getState = function()
{
    var events = [], echo, i;

    for (i = 0; i < this.echoes.length; i++) {
        echo = this.echoes[i];
        events.push({type: 'echo', id: echo.id, owner: echo.owner.id, x: this.round(echo.x), y: this.round(echo.y), life: 0});
    }

    return events;
};

/**
 * A point of an echo's trail. Kills like a trail point of its owner.
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 * @param {Avatar} owner
 */
function EchoBody(x, y, radius, owner)
{
    Body.call(this, x, y, radius, owner);
}

EchoBody.prototype = Object.create(Body.prototype);
EchoBody.prototype.constructor = EchoBody;

/**
 * Echo trails count as old trails in the kill log
 *
 * @return {Boolean}
 */
EchoBody.prototype.killReason = 'echo';

/**
 * Old trail?
 *
 * @return {Boolean}
 */
EchoBody.prototype.isOld = function()
{
    return true;
};
