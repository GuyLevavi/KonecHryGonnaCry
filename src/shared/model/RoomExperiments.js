/**
 * Experimental options: weird extras that work with every game mode.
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
    portals: {
        name: 'Portals',
        description: 'Linked portal pairs on the map: go in one, come out the other. Grab a Portal Gun to drop a new pair right in front of you.'
    },
    ak47: {
        name: 'AK-47',
        description: 'Grab the gun pickup and fire for 4 seconds. Bullets punch holes in trails and kill any head they hit.'
    },
    echoes: {
        name: 'Time Echoes',
        description: 'Every few seconds your timeline splits: an echo of you replays your last 5 seconds of steering from where you are now. Its trail kills, you included.'
    },
    jump: {
        name: 'Jump',
        description: 'Press left and right at the same moment to jump over trails. 3 jumps per round.'
    },
    quantum: {
        name: 'Superposition',
        description: 'Grab the quantum pickup and you split in two. Your branch steers mirrored (left turns it right). If one branch crashes you live on as the other. After 7 seconds the wave function collapses onto one of them at random.'
    }
};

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
        if (this.experimentInfo.hasOwnProperty(name) && this.isExperimentOn(name)) {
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
                    name: this.experimentInfo[name].name,
                    description: this.experimentInfo[name].description
                });
            }
        }
    }

    return this.experimentList;
};
