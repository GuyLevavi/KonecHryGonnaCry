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
    this.running     = false;
    this.zoneIndex   = -1;
    this.flags       = {};

    for (var n = 0; n < names.length; n++) {
        this.flags[names[n]] = true;
    }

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
        case 'jump':
            return new ExperimentJump(manager);
        case 'awards':
            return new ExperimentAwards(manager);
        default:
            return null;
    }
};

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
 * Is this flag on? (also for flags that only tune another experiment, like ak47kills)
 *
 * @param {String} name
 *
 * @return {Boolean}
 */
ExperimentManager.prototype.isOn = function(name)
{
    return this.flags[name] ? true : false;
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

    this.running   = false;
    this.zoneIndex = -1;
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

    this.running = true;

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

    var zone = this.game.zone, i;

    if (zone && zone.index !== this.zoneIndex) {
        this.zoneIndex = zone.index;

        for (i = 0; i < this.experiments.length; i++) {
            this.experiments[i].onZonePhase(zone, zone.index);
        }
    } else if (!zone) {
        this.zoneIndex = -1;
    }

    for (i = 0; i < this.experiments.length; i++) {
        this.experiments[i].update(step);
    }
};

/**
 * A curve died (any cause)
 *
 * @param {Avatar} victim
 * @param {Avatar|null} killer Whose trail, wall or bullet it was (can be the victim)
 * @param {String|null} reason
 */
ExperimentManager.prototype.onKill = function(victim, killer, reason)
{
    if (!this.isActive()) { return; }

    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onKill(victim, killer, reason);
    }
};

/**
 * Steering input from a player (alive or dead)
 *
 * @param {Avatar} avatar
 * @param {Number} move -1, 0 or 1
 */
ExperimentManager.prototype.onMove = function(avatar, move)
{
    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onMove(avatar, move);
    }
};

/**
 * A curve caught a power-up
 *
 * @param {Avatar} avatar
 */
ExperimentManager.prototype.onBonus = function(avatar)
{
    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onBonus(avatar);
    }
};

/**
 * The game is over (sent before the 'end' event)
 */
ExperimentManager.prototype.onEnd = function()
{
    for (var i = 0; i < this.experiments.length; i++) {
        this.experiments[i].onEnd();
    }
};

/**
 * Jump request from a player
 *
 * @param {Avatar} avatar
 */
ExperimentManager.prototype.jump = function(avatar)
{
    if (!this.running || !this.game.inRound) { return; }

    if (avatar.alive && this.byName.jump) {
        this.byName.jump.jump(avatar);
    }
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

    for (i = 0; i < this.experiments.length; i++) {
        events = events.concat(this.experiments[i].getState());
    }

    return events;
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
    this.byName = {};
    this.game   = null;
};
