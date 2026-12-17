/**
 * Extras (Jump and Awards) that work with every game mode.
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
    jump: {
        group: 'extras',
        name: 'Jump',
        description: 'Press left and right together (within 80 ms) to jump over trails. 1 jump per round, and in Battle Royale one more at every storm phase. Everyone sees how many jumps each curve has left.'
    },
    awards: {
        group: 'extras',
        name: 'Awards',
        description: 'Silly titles on the results screen: Butcher, Cockroach, Kamikaze, Hoarder and Wall Hugger.'
    }
};

/**
 * Experiment groups, in display order
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.experimentGroups = [
    {id: 'extras', name: 'Extras', subtitle: 'not in the original'}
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
                    group: this.experimentInfo[name].group || 'extras',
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
