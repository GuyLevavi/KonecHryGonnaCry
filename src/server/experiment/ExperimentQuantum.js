/**
 * Superposition: grab the pickup and your curve splits into two quantum branches.
 * The branch steers with your keys mirrored (left turns it right) and draws a
 * lethal trail in your colour. If either branch crashes you carry on as the
 * other one. When the superposition runs out, the wave function collapses onto
 * one branch at random and the other one vanishes (its trail stays).
 *
 * @param {ExperimentManager} manager
 */
function ExperimentQuantum(manager)
{
    Experiment.call(this, manager);

    this.branches = {};
    this.branchId = 0;
}

ExperimentQuantum.prototype = Object.create(Experiment.prototype);
ExperimentQuantum.prototype.constructor = ExperimentQuantum;

ExperimentQuantum.prototype.name = 'quantum';

ExperimentQuantum.prototype.pickup = 'quantum';

/**
 * How long a superposition lasts (ms)
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.duration = 7000;

/**
 * Flicker warning before the collapse (ms)
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.warning = 1500;

/**
 * Angle between the curve and its branch when it splits (radians)
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.forkAngle = 0.6;

/**
 * Time a new branch flies as a ghost: no trail, no crash (ms)
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.ghostStart = 450;

/**
 * Grace after collapsing onto the branch, so the curve doesn't die on the spot (ms)
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.collapseGrace = 150;

/**
 * Own trail points a branch can't crash into (like a curve's trail latency)
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.trailLatency = 3;

/**
 * Fastest turn a branch mirrors (radians per ms): ignores teleports and swaps
 *
 * @type {Number}
 */
ExperimentQuantum.prototype.maxTurn = 0.012;

/**
 * New round
 */
ExperimentQuantum.prototype.onRoundNew = function()
{
    this.branches = {};
};

/**
 * Round stop
 */
ExperimentQuantum.prototype.onStop = function()
{
    this.branches = {};
};

/**
 * Pickup: split, or refresh the timer if already split
 *
 * @param {Avatar} avatar
 */
ExperimentQuantum.prototype.onPickup = function(avatar)
{
    var branch = this.branches[avatar.id];

    if (branch) {
        branch.time   = this.duration;
        branch.warned = false;
        this.emit({type: 'q:time', id: branch.id, time: branch.time});
        return;
    }

    this.split(avatar);
};

/**
 * Split a curve in two
 *
 * @param {Avatar} avatar
 *
 * @return {Object}
 */
ExperimentQuantum.prototype.split = function(avatar)
{
    var side   = Math.random() < 0.5 ? -1 : 1,
        branch = {
            id: ++this.branchId,
            owner: avatar,
            x: avatar.x,
            y: avatar.y,
            angle: avatar.angle + side * this.forkAngle,
            ownerAngle: avatar.angle,
            radius: avatar.radius,
            time: this.duration,
            age: 0,
            warned: false,
            printing: false,
            printLeft: this.ghostStart * avatar.velocity / 1000,
            lastX: avatar.x,
            lastY: avatar.y,
            bodyCount: 0
        };

    branch.probe = new QuantumProbe(branch);

    this.branches[avatar.id] = branch;
    this.emit({type: 'q:split', id: branch.id, owner: avatar.id, x: this.round(branch.x), y: this.round(branch.y), time: branch.time});

    return branch;
};

/**
 * Update
 *
 * @param {Number} step
 */
ExperimentQuantum.prototype.update = function(step)
{
    var id, branch;

    for (id in this.branches) {
        if (!this.branches.hasOwnProperty(id)) { continue; }

        branch = this.branches[id];

        if (!branch.owner.alive || !branch.owner.player) {
            this.end(branch, 'gone');
            continue;
        }

        if (!this.move(branch, step)) {
            continue;
        }

        branch.time -= step;

        if (!branch.warned && branch.time <= this.warning) {
            branch.warned = true;
            this.emit({type: 'q:warn', id: branch.id, delay: Math.max(0, Math.round(branch.time))});
        }

        if (branch.time <= 0) {
            this.collapse(branch, Math.random() < 0.5);
        }
    }
};

/**
 * Move a branch: mirror the owner's steering, then fly, print and crash
 *
 * @param {Object} branch
 * @param {Number} step
 *
 * @return {Boolean} Is the branch still there?
 */
ExperimentQuantum.prototype.move = function(branch, step)
{
    var owner = branch.owner,
        size  = this.game.world.size,
        limit = this.maxTurn * step,
        delta = owner.angle - branch.ownerAngle,
        speed = owner.velocity / 1000,
        moved;

    // Mirror the owner's steering (inverse power-ups and drunk wobble included)
    branch.ownerAngle = owner.angle;
    branch.angle     -= Math.max(-limit, Math.min(limit, delta));
    branch.radius     = owner.radius;

    branch.x   += Math.cos(branch.angle) * speed * step;
    branch.y   += Math.sin(branch.angle) * speed * step;
    branch.age += step;

    if (branch.x < branch.radius || branch.y < branch.radius || branch.x > size - branch.radius || branch.y > size - branch.radius) {
        if (this.game.borderless) {
            branch.x = (branch.x + size) % size;
            branch.y = (branch.y + size) % size;
            this.mark(branch, true);
        } else {
            this.end(branch, 'crash');
            return false;
        }
        return true;
    }

    if (this.manager.portal(branch, branch.radius)) {
        this.mark(branch, true);
        return true;
    }

    if (branch.age >= this.ghostStart && this.hits(branch)) {
        this.end(branch, 'crash');
        return false;
    }

    moved = this.manager.getDistance(branch.lastX, branch.lastY, branch.x, branch.y);

    if (moved >= branch.radius) {
        branch.printLeft -= moved;

        if (branch.printLeft <= 0) {
            branch.printing  = !branch.printing;
            branch.printLeft = branch.printing ? 45 + Math.random() * 30 : 4 + Math.random() * 1.5;
        }

        this.mark(branch, false);
    }

    return true;
};

/**
 * Did the branch head hit a trail?
 *
 * @param {Object} branch
 *
 * @return {Boolean}
 */
ExperimentQuantum.prototype.hits = function(branch)
{
    var probe = branch.probe;

    probe.x      = branch.x;
    probe.y      = branch.y;
    probe.radius = branch.radius;
    probe.num    = branch.bodyCount;

    return this.game.world.getBody(probe) !== null;
};

/**
 * Leave a point: a lethal body when printing, and tell clients where the branch is
 *
 * @param {Object} branch
 * @param {Boolean} gap Did it jump (wall wrap, portal)?
 */
ExperimentQuantum.prototype.mark = function(branch, gap)
{
    // Like a real curve, a branch leaves no trail until its owner starts printing
    var print = branch.printing && !gap && branch.owner.printManager.active;

    branch.lastX = branch.x;
    branch.lastY = branch.y;

    if (print) {
        this.game.world.addBody(new QuantumBody(branch));
    }

    this.emit({type: 'q:p', id: branch.id, x: this.round(branch.x), y: this.round(branch.y), p: print ? 1 : 0});
};

/**
 * A curve is about to die: if it has a branch, it lives on as the branch
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean} Was the death prevented?
 */
ExperimentQuantum.prototype.preventDeath = function(avatar)
{
    var branch = this.branches[avatar.id];

    if (!branch || branch.age < this.ghostStart) {
        return false;
    }

    this.collapse(branch, true, 'save');

    return true;
};

/**
 * Collapse the superposition
 *
 * @param {Object} branch
 * @param {Boolean} toBranch Does the curve become the branch?
 * @param {String} why
 */
ExperimentQuantum.prototype.collapse = function(branch, toBranch, why)
{
    var avatar = branch.owner;

    if (toBranch) {
        avatar.setPosition(branch.x, branch.y);
        avatar.setAngle(branch.angle);
        avatar.graceTime = Math.max(avatar.graceTime || 0, this.collapseGrace);

        if (avatar.printManager.active) {
            avatar.printManager.lastX = avatar.x;
            avatar.printManager.lastY = avatar.y;
        }
    }

    this.end(branch, why || (toBranch ? 'collapse:branch' : 'collapse:stay'));
};

/**
 * Remove a branch
 *
 * @param {Object} branch
 * @param {String} why
 */
ExperimentQuantum.prototype.end = function(branch, why)
{
    if (this.branches[branch.owner.id] === branch) {
        delete this.branches[branch.owner.id];
    }

    this.emit({type: 'q:end', id: branch.id, owner: branch.owner.id, why: why, x: this.round(branch.x), y: this.round(branch.y)});
};

/**
 * Get the branch of a curve
 *
 * @param {Avatar} avatar
 *
 * @return {Object|null}
 */
ExperimentQuantum.prototype.getBranch = function(avatar)
{
    return this.branches[avatar.id] || null;
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentQuantum.prototype.getState = function()
{
    var events = [], id, branch;

    for (id in this.branches) {
        if (this.branches.hasOwnProperty(id)) {
            branch = this.branches[id];
            events.push({type: 'q:split', id: branch.id, owner: branch.owner.id, x: this.round(branch.x), y: this.round(branch.y), time: Math.round(branch.time)});
        }
    }

    return events;
};

/**
 * A trail point of a quantum branch. Kills like a trail point of its owner.
 *
 * @param {Object} branch
 */
function QuantumBody(branch)
{
    Body.call(this, branch.x, branch.y, branch.radius, branch.owner);

    this.branchId = branch.id;
    this.num      = branch.bodyCount++;
    this.birth    = new Date().getTime();
}

QuantumBody.prototype = Object.create(Body.prototype);
QuantumBody.prototype.constructor = QuantumBody;

QuantumBody.prototype.killReason = 'quantum';

/**
 * A branch doesn't crash into the last few points it just drew
 *
 * @param {Body} body
 *
 * @return {Boolean}
 */
QuantumBody.prototype.match = function(body)
{
    if (body instanceof QuantumProbe && body.branchId === this.branchId) {
        return body.num - this.num > ExperimentQuantum.prototype.trailLatency;
    }

    return true;
};

/**
 * Old trail?
 *
 * @return {Boolean}
 */
QuantumBody.prototype.isOld = function()
{
    return new Date().getTime() - this.birth >= 2000;
};

/**
 * The head of a branch, used to test crashes
 *
 * @param {Object} branch
 */
function QuantumProbe(branch)
{
    Body.call(this, branch.x, branch.y, branch.radius, branch.owner);

    this.branchId = branch.id;
    this.num      = 0;
}

QuantumProbe.prototype = Object.create(Body.prototype);
QuantumProbe.prototype.constructor = QuantumProbe;
