/**
 * Night presets: one click sets the whole room up (mode, look, bonuses, extras).
 *
 * Added to BaseRoomConfig as a mixin. The server applies a preset and sends the
 * whole config back to everyone, so every setting stays editable afterwards.
 *
 * The default is a faithful Achtung, die Kurve (the Flash version) with its 15 power-ups and no extras.
 * Curvytron's power-ups, the other modes, Jump and Awards are all opt-in.
 */

/**
 * Bonuses of the original Curvytron set
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.classicBonuses = [
    'BonusSelfSmall',
    'BonusSelfSlow',
    'BonusSelfFast',
    'BonusSelfMaster',
    'BonusEnemySlow',
    'BonusEnemyFast',
    'BonusEnemyBig',
    'BonusEnemyInverse',
    'BonusEnemyStraightAngle',
    'BonusGameBorderless',
    'BonusAllColor',
    'BonusGameClear'
];

/**
 * The 15 power-ups of the Flash Achtung
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.flashBonuses = Achtung.powerUps.map(function (powerUp) { return powerUp.bonus; });

/**
 * Presets, in display order
 *
 * bonuses: the list of bonuses that are on (all others off), or 'all'
 * experiments: the extras that are on (all others off)
 *
 * @type {Object}
 */
BaseRoomConfig.prototype.nightPresets = {
    achtung: {
        name: 'Achtung',
        description: 'The default: a faithful Achtung, die Kurve (the smooth Flash version) with all 15 of its power-ups. Its speed, turning, line width, holes, 760 px field, scoring and win-by-2 rule. No extras.',
        mode: 'classic',
        look: 'flash',
        arcade: false,
        variables: {bonusRate: 0, mapSize: 0, holeSize: 0},
        bonuses: BaseRoomConfig.prototype.flashBonuses,
        experiments: []
    },
    pure: {
        name: 'No power-ups',
        description: 'The Flash Achtung with the power-ups off: just curves, holes and nerve.',
        mode: 'classic',
        look: 'flash',
        arcade: false,
        variables: {bonusRate: 0, mapSize: 0, holeSize: 0},
        bonuses: [],
        experiments: []
    },
    lan: {
        name: 'LAN night',
        description: 'Achtung with Curvytron power-ups and Extended Arcade (no Bomb or Cheese), one Jump a round and awards.',
        mode: 'classic',
        look: 'curvytron',
        arcade: true,
        variables: {bonusRate: 0, mapSize: 0, holeSize: 0},
        bonuses: [
            'BonusSelfSmall', 'BonusSelfSlow', 'BonusSelfFast', 'BonusSelfMaster',
            'BonusEnemySlow', 'BonusEnemyFast', 'BonusEnemyBig', 'BonusEnemyInverse', 'BonusEnemyStraightAngle',
            'BonusAllColor', 'BonusGameClear',
            'BonusEnemyHide', 'BonusGameClosingWalls', 'BonusGameBubbles'
        ],
        experiments: ['jump', 'awards']
    },
    party: {
        name: 'Party',
        description: 'Mode Roulette with every power-up, Extended Arcade, Jump and awards.',
        mode: 'roulette',
        look: 'curvytron',
        arcade: true,
        variables: {bonusRate: 0.2, mapSize: 0.1, holeSize: 0},
        bonuses: 'all',
        experiments: ['jump', 'awards']
    },
    royale: {
        name: 'Royale night',
        description: 'Battle Royale with Jump (one more at every storm phase) and awards. No Bomb or Cheese.',
        mode: 'royale',
        look: 'curvytron',
        arcade: true,
        variables: {bonusRate: 0, mapSize: 0.1, holeSize: 0},
        bonuses: [
            'BonusSelfSmall', 'BonusSelfSlow', 'BonusSelfFast', 'BonusSelfMaster',
            'BonusEnemySlow', 'BonusEnemyFast', 'BonusEnemyBig', 'BonusEnemyInverse', 'BonusEnemyStraightAngle',
            'BonusAllColor', 'BonusGameClear', 'BonusGameBorderless',
            'BonusEnemyHide', 'BonusGameClosingWalls', 'BonusGameBubbles'
        ],
        experiments: ['jump', 'awards']
    }
};

/**
 * Preset exists?
 *
 * @param {String} name
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.nightPresetExists = function(name)
{
    return this.nightPresets.hasOwnProperty(name);
};

/**
 * Apply a night preset to this config (keeps max score, open and password)
 *
 * @param {String} name
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.applyNightPreset = function(name)
{
    if (!this.nightPresetExists(name)) { return false; }

    var preset = this.nightPresets[name],
        bonus, variable, experiment;

    this.setMode(preset.mode);
    this.setLook(preset.look);
    this.setArcade(preset.arcade);

    for (variable in preset.variables) {
        if (preset.variables.hasOwnProperty(variable)) {
            this.setVariable(variable, preset.variables[variable]);
        }
    }

    for (bonus in this.bonuses) {
        if (this.bonuses.hasOwnProperty(bonus)) {
            this.setBonus(bonus, preset.bonuses === 'all' || preset.bonuses.indexOf(bonus) >= 0);
        }
    }

    this.experiments = this.getDefaultExperiments();

    for (experiment = 0; experiment < preset.experiments.length; experiment++) {
        this.setExperiment(preset.experiments[experiment], true);
    }

    return true;
};

/**
 * Which night preset does the config match right now? null if none.
 *
 * @return {String|null}
 */
BaseRoomConfig.prototype.getMatchingNightPreset = function()
{
    var preset, name, bonus, variable, ok;

    for (name in this.nightPresets) {
        if (!this.nightPresets.hasOwnProperty(name)) { continue; }

        preset = this.nightPresets[name];
        ok     = this.getMode() === preset.mode && this.getLook() === preset.look && this.arcade === preset.arcade;

        for (variable in preset.variables) {
            if (ok && preset.variables.hasOwnProperty(variable)) {
                ok = Math.abs(this.variables[variable] - preset.variables[variable]) < 0.001;
            }
        }

        for (bonus in this.bonuses) {
            if (ok && this.bonuses.hasOwnProperty(bonus)) {
                ok = this.bonuses[bonus] === (preset.bonuses === 'all' || preset.bonuses.indexOf(bonus) >= 0);
            }
        }

        for (variable in this.experimentInfo) {
            if (ok && this.experimentInfo.hasOwnProperty(variable)) {
                ok = this.isExperimentOn(variable) === (preset.experiments.indexOf(variable) >= 0);
            }
        }

        if (ok) { return name; }
    }

    return null;
};

/**
 * Night presets for the settings view
 *
 * @return {Array}
 */
BaseRoomConfig.prototype.getNightPresetList = function()
{
    if (!this.nightPresetList) {
        this.nightPresetList = [];

        for (var name in this.nightPresets) {
            if (this.nightPresets.hasOwnProperty(name)) {
                this.nightPresetList.push({id: name, name: this.nightPresets[name].name, description: this.nightPresets[name].description});
            }
        }
    }

    return this.nightPresetList;
};
