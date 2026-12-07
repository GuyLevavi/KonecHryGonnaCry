/**
 * Experiment: one weird extra (portals, guns, echoes, jump), run by the ExperimentManager.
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
 * Pickup type this experiment drops on the map, or null
 *
 * @type {String|null}
 */
Experiment.prototype.pickup = null;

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
 * A curve caught this experiment's pickup
 *
 * @param {Avatar} avatar
 */
Experiment.prototype.onPickup = function(avatar) {};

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
