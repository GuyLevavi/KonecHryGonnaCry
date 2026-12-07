/**
 * Experiment manager: runs the experimental options turned on in the room
 * settings, on top of whatever game mode is playing.
 *
 * Everything it sends to clients goes through the single 'experiment' event.
 *
 * @param {Game} game
 * @param {Array} names Experiments that are on
 */
function ExperimentManager(game, names)
{
    this.game        = game;
    this.experiments = [];
    this.byName      = {};
    this.pickups     = [];
    this.pickupId    = 0;
    this.pickupTimer = 0;
    this.running     = false;

    for (var experiment, i = 0; i < names.length; i++) {
        experiment = ExperimentManager.create(this, names[i]);

        if (experiment) {
            this.experiments.push(experiment);
            this.byName[experiment.name] = experiment;
        }
    }
}

/**
 * Create an experiment by name
 *
 * @param {ExperimentManager} manager
 * @param {String} name
 *
 * @return {Experiment|null}
 */
ExperimentManager.create = function(manager, name)
{
    switch (name) {
        case 'portals':
            return new ExperimentPortals(manager);
        case 'ak47':
            return new ExperimentGuns(manager);
        case 'echoes':
            return new ExperimentEchoes(manager);
        case 'jump':
            return new ExperimentJump(manager);
        case 'quantum':
            return new ExperimentQuantum(manager);
        default:
            return null;
    }
};

/**
 * Pickup catch distance (added to the curve radius)
 *
 * @type {Number}
 */
ExperimentManager.prototype.pickupRadius = 2.2;

/**
 * Most pickups on the map at once
 *
 * @type {Number}
 */
ExperimentManager.prototype.maxPickups = 2;

/**
 * Is anything on?
 *
 * @return {Boolean}
 */
ExperimentManager.prototype.isActive = function()
{
    return this.experiments.length > 0;
};

/**
 * Get an experiment by name
 *
 * @param {String} name
 *
 * @return {Experiment|null}
 */
ExperimentManager.prototype.get = function(name)
{
    return this.byName[name] || null;
};

/**
 * Send an event to every client
 *
 * @param {Object} data
 */
ExperimentManager.prototype.emit = function(data)
{
    if (this.game) {
        this.game.emit('experiment', data);
    }
};

/**
 * New round
 */
ExperimentManager.prototype.onRoundNew = function()
{
    if (!this.isActive()) { return; }

    this.running       = false;
    this.pickups.length = 0;
    this.emit({type: 'reset'});

    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onRoundNew();
    }
};

/**
 * Round start
 */
ExperimentManager.prototype.onStart = function()
{
    if (!this.isActive()) { return; }

    this.running     = true;
    this.pickupTimer = 3000 + Math.random() * 2000;

    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onStart();
    }
};

/**
 * Round stop
 */
ExperimentManager.prototype.onStop = function()
{
    if (!this.isActive()) { return; }

    this.running = false;

    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onStop();
    }
};

/**
 * Every frame, after the curves moved
 *
 * @param {Number} step
 */
ExperimentManager.prototype.update = function(step)
{
    if (!this.running || !this.game.inRound || !this.game.world.active) { return; }

    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].update(step);
    }

    this.updatePickups(step);
};

/**
 * Spawn and catch pickups
 *
 * @param {Number} step
 */
ExperimentManager.prototype.updatePickups = function(step)
{
    var types = this.getPickupTypes(),
        avatar, pickup, i, j;

    if (!types.length) { return; }

    this.pickupTimer -= step;

    if (this.pickupTimer <= 0) {
        this.pickupTimer = 6000 + Math.random() * 4000;

        if (this.pickups.length < this.maxPickups) {
            this.spawnPickup(types[Math.floor(Math.random() * types.length)]);
        }
    }

    for (i = this.pickups.length - 1; i >= 0; i--) {
        pickup = this.pickups[i];

        for (j = this.game.avatars.items.length - 1; j >= 0; j--) {
            avatar = this.game.avatars.items[j];

            if (avatar.alive && this.getDistance(avatar.x, avatar.y, pickup.x, pickup.y) < avatar.radius + this.pickupRadius) {
                this.pickups.splice(i, 1);
                this.emit({type: 'pickup:clear', id: pickup.id, avatar: avatar.id});
                this.byName[pickup.experiment].onPickup(avatar);
                break;
            }
        }
    }
};

/**
 * Pickup types of the experiments that are on
 *
 * @return {Array}
 */
ExperimentManager.prototype.getPickupTypes = function()
{
    var types = [];

    for (var i = 0; i < this.experiments.length; i++) {
        if (this.experiments[i].pickup) {
            types.push(this.experiments[i]);
        }
    }

    return types;
};

/**
 * Drop a pickup somewhere free
 *
 * @param {Experiment} experiment
 *
 * @return {Object}
 */
ExperimentManager.prototype.spawnPickup = function(experiment)
{
    var position = this.getFreePosition(3, 6),
        pickup   = {
            id: ++this.pickupId,
            experiment: experiment.name,
            kind: experiment.pickup,
            x: position[0],
            y: position[1]
        };

    this.pickups.push(pickup);
    this.emit({type: 'pickup', id: pickup.id, kind: pickup.kind, x: this.round(pickup.x), y: this.round(pickup.y)});

    return pickup;
};

/**
 * A random position away from trails and allowed by the mode
 *
 * @param {Number} radius
 * @param {Number} margin
 *
 * @return {Array}
 */
ExperimentManager.prototype.getFreePosition = function(radius, margin)
{
    var world = this.game.world,
        size  = world.size,
        edge  = Math.min(radius + margin, size / 3),
        probe = new Body(0, 0, radius, null),
        tries;

    for (tries = 0; tries < 80; tries++) {
        probe.x = edge + Math.random() * (size - 2 * edge);
        probe.y = edge + Math.random() * (size - 2 * edge);

        if (this.game.isPositionAllowed(probe.x, probe.y, radius) && !world.getBody(probe)) {
            break;
        }
    }

    return [probe.x, probe.y];
};

/**
 * Kill a curve on behalf of an experiment
 *
 * @param {Avatar} victim
 * @param {Avatar|null} killer
 * @param {String} reason
 */
ExperimentManager.prototype.kill = function(victim, killer, reason)
{
    if (!victim.alive) { return; }

    this.game.kill(victim, killer ? {data: killer, isOld: function () { return false; }} : null, this.game.deaths.count(), reason);
};

/**
 * Send something through a portal if it touches one (works for anything with x, y and angle)
 *
 * @param {Object} entity
 *
 * @return {Boolean} Did it teleport?
 */
ExperimentManager.prototype.portal = function(entity, radius)
{
    var portals = this.byName.portals;

    return portals ? portals.tryTeleport(entity, radius || 0) : false;
};

/**
 * Jump request from a player
 *
 * @param {Avatar} avatar
 */
ExperimentManager.prototype.jump = function(avatar)
{
    if (this.byName.jump && this.running && this.game.inRound) {
        this.byName.jump.jump(avatar);
    }
};

/**
 * Deaths an experiment can undo: crashes into trails, walls and bullets.
 * Mode deaths (storm, hot potato, black hole) always count.
 *
 * @type {Object}
 */
ExperimentManager.prototype.savableDeaths = {none: true, echo: true, quantum: true, shot: true};

/**
 * A curve is about to die: can an experiment save it?
 *
 * @param {Avatar} avatar
 * @param {Body|null} killer
 * @param {String} reason
 *
 * @return {Boolean} Was the death prevented?
 */
ExperimentManager.prototype.preventDeath = function(avatar, killer, reason)
{
    var quantum = this.byName.quantum;

    if (!quantum || !this.running || !this.game.inRound || !this.savableDeaths[reason || 'none']) {
        return false;
    }

    return quantum.preventDeath(avatar);
};

/**
 * Events for a spectator joining mid-round
 *
 * @return {Array}
 */
ExperimentManager.prototype.getState = function()
{
    var events = [], i;

    if (!this.isActive()) { return events; }

    events.push({type: 'reset'});

    for (i = 0; i < this.pickups.length; i++) {
        events.push({type: 'pickup', id: this.pickups[i].id, kind: this.pickups[i].kind, x: this.round(this.pickups[i].x), y: this.round(this.pickups[i].y)});
    }

    for (i = 0; i < this.experiments.length; i++) {
        events = events.concat(this.experiments[i].getState());
    }

    return events;
};

/**
 * Distance between two points
 *
 * @return {Number}
 */
ExperimentManager.prototype.getDistance = function(fromX, fromY, toX, toY)
{
    return Math.sqrt(Math.pow(fromX - toX, 2) + Math.pow(fromY - toY, 2));
};

/**
 * Round a coordinate for the network
 *
 * @param {Number} value
 *
 * @return {Number}
 */
ExperimentManager.prototype.round = function(value)
{
    return Math.round(value * 100) / 100;
};

/**
 * Clean up
 */
ExperimentManager.prototype.destroy = function()
{
    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].destroy();
    }

    this.experiments.length = 0;
    this.byName  = {};
    this.pickups.length = 0;
    this.game    = null;
};
