/**
 * Extras (party extras and experimental options) that work with every game mode.
 *
 * Added to BaseRoomConfig as a mixin, so the room config itself only stores
 * the flags (this.experiments) and serializes them.
 */

/**
 * Experiments, in display order
 *
 * @type {Object}
 */
BaseRoomConfig.prototype.experimentInfo = {
    revenge: {
        group: 'party',
        name: 'Revenge riders',
        description: 'Dead curves ride the arena edge with their turn keys. Press both keys together to drop a short wall pointing inward (one at a time, every 7 seconds). A revenge kill scores a point.'
    },
    shield: {
        group: 'party',
        name: 'Underdog shield',
        description: 'From the second round on, the last-place player (the bottom third with 6 or more) starts with a ring that absorbs one crash into a trail.'
    },
    killcredit: {
        group: 'party',
        name: 'Kill credit',
        description: '+1 point to whoever\'s trail, wall or bullet killed you. Your own trail gives nothing. Rewards cutting people off instead of hiding.'
    },
    awards: {
        group: 'party',
        name: 'Awards',
        description: 'Silly titles on the results screen: Butcher, Cockroach, Kamikaze, Hoarder, Avenger and Underdog.'
    },
    airdrops: {
        group: 'party',
        name: 'Airdrops',
        description: 'Battle Royale and Closing Walls: at each storm phase a target appears inside the next safe zone, and 3 seconds later a strong pickup lands there.'
    },
    slipstream: {
        group: 'party',
        name: 'Slipstream',
        description: 'Driving close along any trail speeds you up, up to +30%. Hugging walls becomes a risk worth taking.'
    },
    portals: {
        group: 'experimental',
        name: 'Portals',
        description: 'Linked portal pairs on the map: go in one, come out the other. Grab a Portal Gun to drop a new pair right in front of you (the exit shows up 1 second early).'
    },
    ak47: {
        group: 'experimental',
        name: 'AK-47',
        description: 'A rare gun pickup: fire for 4 seconds. Bullets punch holes in trails. Turn on "Lethal bullets" to make them kill heads too.'
    },
    ak47kills: {
        group: 'experimental',
        name: 'Lethal bullets',
        description: 'With AK-47 on: bullets also kill any head they hit, and the shooter gets the kill.'
    },
    echoes: {
        group: 'experimental',
        name: 'Time Echoes',
        description: 'Every few seconds your timeline splits: an echo of you replays your last 5 seconds of steering from where you are now. Its trail is drawn lighter and kills, you included.'
    },
    jump: {
        group: 'experimental',
        name: 'Jump',
        description: 'Press left and right together (within 80 ms) to jump over trails. 3 jumps per round, and in Battle Royale one more at every storm phase.'
    },
    quantum: {
        group: 'experimental',
        name: 'Superposition',
        description: 'Grab the violet double-ring pickup and you split in two. Your branch steers mirrored (left turns it right). If one branch crashes you live on as the other. After 7 seconds the wave function collapses onto one of them at random.'
    }
};

/**
 * Experiment groups, in display order
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.experimentGroups = [
    {id: 'party', name: 'Party extras', subtitle: 'keep everyone in the game'},
    {id: 'experimental', name: 'Experimental', subtitle: 'weird and unbalanced'}
];

/**
 * Default experiment flags (all off)
 *
 * @return {Object}
 */
BaseRoomConfig.prototype.getDefaultExperiments = function()
{
    var experiments = {};

    for (var name in this.experimentInfo) {
        if (this.experimentInfo.hasOwnProperty(name)) {
            experiments[name] = false;
        }
    }

    return experiments;
};

/**
 * Experiment exists?
 *
 * @param {String} name
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.experimentExists = function(name)
{
    return this.experimentInfo.hasOwnProperty(name);
};

/**
 * Turn an experiment on or off
 *
 * @param {String} name
 * @param {Boolean} enabled
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setExperiment = function(name, enabled)
{
    if (!this.experimentExists(name)) { return false; }

    if (!this.experiments) {
        this.experiments = this.getDefaultExperiments();
    }

    this.experiments[name] = enabled ? true : false;

    return true;
};

/**
 * Set every experiment flag from serialized data
 *
 * @param {Object} data
 */
BaseRoomConfig.prototype.setExperiments = function(data)
{
    this.experiments = this.getDefaultExperiments();

    if (!data) { return; }

    for (var name in data) {
        if (data.hasOwnProperty(name)) {
            this.setExperiment(name, data[name]);
        }
    }
};

/**
 * Is this experiment on?
 *
 * @param {String} name
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.isExperimentOn = function(name)
{
    return this.experiments && this.experiments[name] ? true : false;
};

/**
 * Names of the experiments that are on
 *
 * @return {Array}
 */
BaseRoomConfig.prototype.getActiveExperiments = function()
{
    var active = [];

    for (var name in this.experimentInfo) {
        if (this.experimentInfo.hasOwnProperty(name) && this.isExperimentOn(name) && this.isExperimentAvailable(name)) {
            active.push(name);
        }
    }

    return active;
};

/**
 * Experiments for the settings view
 *
 * @return {Array}
 */
BaseRoomConfig.prototype.getExperimentList = function()
{
    if (!this.experimentList) {
        this.experimentList = [];

        for (var name in this.experimentInfo) {
            if (this.experimentInfo.hasOwnProperty(name)) {
                this.experimentList.push({
                    id: name,
                    group: this.experimentInfo[name].group || 'experimental',
                    name: this.experimentInfo[name].name,
                    description: this.experimentInfo[name].description
                });
            }
        }
    }

    return this.experimentList;
};

/**
 * Experiments of one group, for the settings view
 *
 * @param {String} group
 *
 * @return {Array}
 */
BaseRoomConfig.prototype.getExperimentGroup = function(group)
{
    if (!this.experimentGroupLists) {
        this.experimentGroupLists = {};
    }

    if (!this.experimentGroupLists[group]) {
        this.experimentGroupLists[group] = this.getExperimentList().filter(function (experiment) {
            return experiment.group === group;
        });
    }

    return this.experimentGroupLists[group];
};
