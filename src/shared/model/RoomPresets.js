/**
 * Night presets: one click sets the whole room up (mode, look, bonuses, extras).
 *
 * Added to BaseRoomConfig as a mixin. The server applies a preset and sends the
 * whole config back to everyone, so every setting stays editable afterwards.
 *
 * The curated rule (from the gameplay review): the game is about space running out,
 * so a preset adds at most two ways to escape a trap (Jump, Portals, Bomb, Cheese, AK-47, Clear, Borderless).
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
 * Presets, in display order
 *
 * bonuses: the list of bonuses that are on (all others off), or 'all'
 * experiments: the extras that are on (all others off)
 *
 * @type {Object}
 */
BaseRoomConfig.prototype.nightPresets = {
    lan: {
        name: 'LAN night',
        description: 'The curated default. Classic rules, Extended Arcade without Bomb and Cheese, Jump as the one escape, and party extras so nobody waits around.',
        mode: 'classic',
        og: false,
        arcade: true,
        variables: {bonusRate: 0, mapSize: 0.1, holeSize: 0},
        bonuses: [
            'BonusSelfSmall', 'BonusSelfSlow', 'BonusSelfFast', 'BonusSelfMaster',
            'BonusEnemySlow', 'BonusEnemyFast', 'BonusEnemyBig', 'BonusEnemyInverse', 'BonusEnemyStraightAngle',
            'BonusAllColor', 'BonusGameClear',
            'BonusEnemyHide', 'BonusEnemyDrunk', 'BonusGameClosingWalls', 'BonusGameBubbles'
        ],
        experiments: ['jump', 'revenge', 'shield', 'awards', 'airdrops']
    },
    og: {
        name: 'OG night',
        description: 'Like 1995: OG look, Classic, no power-ups, no extras. Just curves.',
        mode: 'classic',
        og: true,
        arcade: false,
        variables: {bonusRate: 0, mapSize: 0, holeSize: 0},
        bonuses: [],
        experiments: []
    },
    party: {
        name: 'Party',
        description: 'Mode Roulette with Extended Arcade, Jump and Portals, revenge riders, kill credit and awards.',
        mode: 'roulette',
        og: false,
        arcade: true,
        variables: {bonusRate: 0.2, mapSize: 0.1, holeSize: 0},
        bonuses: 'all',
        experiments: ['jump', 'portals', 'revenge', 'killcredit', 'awards']
    },
    royale: {
        name: 'Royale night',
        description: 'Battle Royale with Jump (one back per storm phase), a rare AK-47 that only cuts trails, airdrops and revenge riders. No Bomb or Cheese.',
        mode: 'royale',
        og: false,
        arcade: true,
        variables: {bonusRate: 0, mapSize: 0.1, holeSize: 0},
        bonuses: [
            'BonusSelfSmall', 'BonusSelfSlow', 'BonusSelfFast', 'BonusSelfMaster',
            'BonusEnemySlow', 'BonusEnemyFast', 'BonusEnemyBig', 'BonusEnemyInverse', 'BonusEnemyStraightAngle',
            'BonusAllColor', 'BonusGameClear', 'BonusGameBorderless',
            'BonusEnemyHide', 'BonusEnemyDrunk', 'BonusGameClosingWalls', 'BonusGameBubbles'
        ],
        experiments: ['jump', 'ak47', 'revenge', 'airdrops', 'awards']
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
    this.setOg(preset.og);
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
        ok     = this.getMode() === preset.mode && this.og === preset.og && this.arcade === preset.arcade;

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
