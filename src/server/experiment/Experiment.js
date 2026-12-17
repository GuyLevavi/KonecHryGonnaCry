/**
 * Experiment: one extra (Jump or Awards), run by the ExperimentManager.
 *
 * @param {ExperimentManager} manager
 */
function Experiment(manager)
{
    this.manager = manager;
    this.game    = manager.game;
}

/**
 * Name (matches the room config flag)
 *
 * @type {String}
 */
Experiment.prototype.name = 'experiment';

/**
 * New round: reset everything
 */
Experiment.prototype.onRoundNew = function() {};

/**
 * Round start: curves start moving
 */
Experiment.prototype.onStart = function() {};

/**
 * Round stop
 */
Experiment.prototype.onStop = function() {};

/**
 * Every frame, after the curves moved
 *
 * @param {Number} step
 */
Experiment.prototype.update = function(step) {};

/**
 * A curve died
 *
 * @param {Avatar} victim
 * @param {Avatar|null} killer Whose trail it was (can be the victim)
 * @param {String|null} reason
 */
Experiment.prototype.onKill = function(victim, killer, reason) {};

/**
 * Steering input (also from dead players)
 *
 * @param {Avatar} avatar
 * @param {Number} move
 */
Experiment.prototype.onMove = function(avatar, move) {};

/**
 * A curve caught a power-up or pickup
 *
 * @param {Avatar} avatar
 */
Experiment.prototype.onBonus = function(avatar) {};

/**
 * The storm (zone) entered a new phase
 *
 * @param {Zone} zone
 * @param {Number} index
 */
Experiment.prototype.onZonePhase = function(zone, index) {};

/**
 * The game is over
 */
Experiment.prototype.onEnd = function() {};

/**
 * Events to send to a spectator joining mid-round
 *
 * @return {Array}
 */
Experiment.prototype.getState = function()
{
    return [];
};

/**
 * Send an event to every client
 *
 * @param {Object} data
 */
Experiment.prototype.emit = function(data)
{
    this.manager.emit(data);
};

/**
 * Round a coordinate for the network
 *
 * @param {Number} value
 *
 * @return {Number}
 */
Experiment.prototype.round = function(value)
{
    return Math.round(value * 100) / 100;
};

/**
 * Clean up
 */
Experiment.prototype.destroy = function()
{
    this.manager = null;
    this.game    = null;
};
