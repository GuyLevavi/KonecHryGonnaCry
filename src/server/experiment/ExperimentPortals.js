/**
 * Portals: linked pairs of portals. Anything that enters one comes out of the
 * other, still heading the same way. One pair stays all round, and the Portal
 * Gun pickup drops a short-lived pair right in front of the curve that grabs it.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentPortals(manager)
{
    Experiment.call(this, manager);

    this.pairs     = [];
    this.pairId    = 0;
    this.cooldowns = {};
}

ExperimentPortals.prototype = Object.create(Experiment.prototype);
ExperimentPortals.prototype.constructor = ExperimentPortals;

ExperimentPortals.prototype.name   = 'portals';
ExperimentPortals.prototype.pickup = 'portalgun';

/**
 * Portal radius
 *
 * @type {Number}
 */
ExperimentPortals.prototype.radius = 2.6;

/**
 * Lifetime of a Portal Gun pair (ms)
 *
 * @type {Number}
 */
ExperimentPortals.prototype.gunLifetime = 15000;

/**
 * Most pairs at once (the oldest gun pair closes first)
 *
 * @type {Number}
 */
ExperimentPortals.prototype.maxPairs = 4;

/**
 * Time before a curve can use a portal again (ms)
 *
 * @type {Number}
 */
ExperimentPortals.prototype.cooldown = 500;

/**
 * Collision grace when coming out of a portal (ms)
 *
 * @type {Number}
 */
ExperimentPortals.prototype.grace = 250;

/**
 * Pair colors, as [entrance, exit]
 *
 * @type {Array}
 */
ExperimentPortals.prototype.colors = [
    ['#2f9bff', '#ff8a1f'],
    ['#b84dff', '#3dff9e'],
    ['#ff3d8b', '#f4ff3d'],
    ['#3de8ff', '#ff4b3d']
];

/**
 * New round
 */
ExperimentPortals.prototype.onRoundNew = function()
{
    this.pairs.length = 0;
    this.cooldowns    = {};
    this.reopen       = 0;
};

/**
 * Round start: open the fixed pair
 */
ExperimentPortals.prototype.onStart = function()
{
    this.openFixed();
};

/**
 * Open the round's fixed pair, far apart
 */
ExperimentPortals.prototype.openFixed = function()
{
    var size = this.game.world.size,
        a, b, tries;

    for (tries = 0; tries < 30; tries++) {
        a = this.manager.getFreePosition(this.radius, 10);
        b = this.manager.getFreePosition(this.radius, 10);

        if (this.getDistance(a, b) > size / 2.5) { break; }
    }

    this.open(a, b, 0);
};

/**
 * Portal Gun: time before a new pair works (ms)
 *
 * @type {Number}
 */
ExperimentPortals.prototype.armTime = 1000;

/**
 * Open a pair
 *
 * @param {Array} a
 * @param {Array} b
 * @param {Number} lifetime 0 for the whole round
 *
 * @return {Object}
 */
ExperimentPortals.prototype.open = function(a, b, lifetime, arm)
{
    var id     = ++this.pairId,
        colors = this.colors[(id - 1) % this.colors.length],
        pair   = {id: id, a: a, b: b, colors: colors, life: lifetime || 0, arm: arm || 0};

    while (this.pairs.length >= this.maxPairs) {
        this.close(this.getOldestTemporary() || this.pairs[0]);
    }

    this.pairs.push(pair);
    this.emit(this.serialize(pair));

    return pair;
};

/**
 * Close a pair
 *
 * @param {Object} pair
 */
ExperimentPortals.prototype.close = function(pair)
{
    var index = this.pairs.indexOf(pair);

    if (index >= 0) {
        this.pairs.splice(index, 1);
        this.emit({type: 'portal:close', id: pair.id});
    }
};

/**
 * Oldest short-lived pair
 *
 * @return {Object|null}
 */
ExperimentPortals.prototype.getOldestTemporary = function()
{
    for (var i = 0; i < this.pairs.length; i++) {
        if (this.pairs[i].life > 0) { return this.pairs[i]; }
    }

    return null;
};

/**
 * Update
 *
 * @param {Number} step
 */
ExperimentPortals.prototype.update = function(step)
{
    var avatar, pair, id, i;

    for (i = this.pairs.length - 1; i >= 0; i--) {
        pair = this.pairs[i];

        if (pair.arm > 0) {
            pair.arm -= step;
        }

        if (pair.life > 0) {
            pair.life -= step;

            if (pair.life <= 0) {
                this.close(pair);
                continue;
            }
        }

        // The storm moves on: a portal left outside the safe zone closes (the fixed pair moves inside)
        if (this.game.zone && (!this.game.zone.contains(pair.a[0], pair.a[1], this.radius) || !this.game.zone.contains(pair.b[0], pair.b[1], this.radius))) {
            this.close(pair);

            if (!pair.life) {
                this.reopen = 1500;
            }
        }
    }

    if (this.reopen > 0) {
        this.reopen -= step;

        if (this.reopen <= 0 && this.game.zone && this.game.zone.radius > this.radius * 8) {
            this.openFixed();
        }
    }

    for (id in this.cooldowns) {
        if (this.cooldowns.hasOwnProperty(id)) {
            this.cooldowns[id] -= step;
            if (this.cooldowns[id] <= 0) { delete this.cooldowns[id]; }
        }
    }

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.alive && !this.cooldowns['a' + avatar.id] && this.tryTeleport(avatar, avatar.radius)) {
            this.cooldowns['a' + avatar.id] = this.cooldown;
            avatar.graceTime = Math.max(avatar.graceTime || 0, this.grace);
            avatar.printManager.lastX = avatar.x;
            avatar.printManager.lastY = avatar.y;
            this.emit({type: 'portal:use', id: this.lastUsed, avatar: avatar.id});
        }
    }
};

/**
 * Teleport anything with x, y and angle that touches a portal
 *
 * @param {Object} entity
 * @param {Number} radius
 *
 * @return {Boolean}
 */
ExperimentPortals.prototype.tryTeleport = function(entity, radius)
{
    var pair, to, i, out, x, y;

    for (i = this.pairs.length - 1; i >= 0; i--) {
        pair = this.pairs[i];

        if (pair.arm > 0) {
            continue;
        }

        if (this.touches(entity, pair.a, radius)) {
            to = pair.b;
        } else if (this.touches(entity, pair.b, radius)) {
            to = pair.a;
        } else {
            continue;
        }

        // Come out just past the far edge of the exit, same heading
        out = this.radius + radius + 0.6;
        x   = to[0] + Math.cos(entity.angle) * out;
        y   = to[1] + Math.sin(entity.angle) * out;

        if (typeof(entity.setPosition) === 'function') {
            entity.setPosition(x, y);
        } else {
            entity.x = x;
            entity.y = y;
        }

        this.lastUsed = pair.id;

        return true;
    }

    return false;
};

/**
 * Does the entity touch this portal, while heading into it?
 *
 * @param {Object} entity
 * @param {Array} portal
 * @param {Number} radius
 *
 * @return {Boolean}
 */
ExperimentPortals.prototype.touches = function(entity, portal, radius)
{
    var dx = portal[0] - entity.x,
        dy = portal[1] - entity.y;

    if (Math.sqrt(dx * dx + dy * dy) > this.radius * 0.7 + radius) {
        return false;
    }

    // Only when moving towards the centre, so the exit doesn't suck you back in
    return dx * Math.cos(entity.angle) + dy * Math.sin(entity.angle) > 0;
};

/**
 * Portal Gun: a pair right in front of the curve, the exit somewhere random
 *
 * @param {Avatar} avatar
 */
ExperimentPortals.prototype.onPickup = function(avatar)
{
    var size     = this.game.world.size,
        distance = 18,
        margin   = this.radius + 2,
        ax       = Math.min(size - margin, Math.max(margin, avatar.x + Math.cos(avatar.angle) * distance)),
        ay       = Math.min(size - margin, Math.max(margin, avatar.y + Math.sin(avatar.angle) * distance)),
        exit     = this.manager.getFreePosition(this.radius, 10);

    this.game.blast(exit[0], exit[1], this.radius + 1.5);
    // The pair shows up right away but only works after armTime, so everyone sees where the exit is
    this.open([ax, ay], exit, this.gunLifetime, this.armTime);
};

/**
 * Serialize a pair
 *
 * @param {Object} pair
 *
 * @return {Object}
 */
ExperimentPortals.prototype.serialize = function(pair)
{
    return {
        type: 'portal',
        id: pair.id,
        a: [this.round(pair.a[0]), this.round(pair.a[1])],
        b: [this.round(pair.b[0]), this.round(pair.b[1])],
        colors: pair.colors,
        radius: this.radius,
        life: Math.round(pair.life),
        arm: Math.max(0, Math.round(pair.arm || 0))
    };
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentPortals.prototype.getState = function()
{
    return this.pairs.map(this.serialize, this);
};

/**
 * Distance between two points
 *
 * @return {Number}
 */
ExperimentPortals.prototype.getDistance = function(a, b)
{
    return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2));
};
