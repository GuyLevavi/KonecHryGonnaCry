/**
 * Base room configuration
 */
function BaseRoomConfig(room)
{
    EventEmitter.call(this);

    this.room     = room;
    this.maxScore = null;
    this.open     = true;
    this.password = null;
    this.mode     = 'classic';
    this.arcade   = false;
    this.og       = false;
    this.planet   = false;

    this.experiments = this.getDefaultExperiments();

    this.variables = {
        bonusRate: 0,
        mapSize: this.defaultMapSize,
        holeSize: 0
    };

    this.bonuses  = {
        BonusSelfSmall: true,
        BonusSelfSlow: true,
        BonusSelfFast: true,
        BonusSelfMaster: true,
        BonusEnemySlow: true,
        BonusEnemyFast: true,
        BonusEnemyBig: true,
        BonusEnemyInverse: true,
        BonusEnemyStraightAngle: true,
        BonusGameBorderless: true,
        BonusAllColor: true,
        BonusGameClear: true,
        BonusSelfBomb: true,
        BonusEnemyHide: true,
        BonusEnemyCheese: true,
        BonusEnemyDrunk: true,
        BonusGameClosingWalls: true,
        BonusGameBubbles: true
    };
}

BaseRoomConfig.prototype = Object.create(EventEmitter.prototype);
BaseRoomConfig.prototype.constructor = BaseRoomConfig;

/**
 * Password length
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.passwordLength = 4;

/**
 * Default "Map size" setting: x1.2 of the original Curvytron map
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.defaultMapSize = 0.1;

/**
 * Hole size at the middle of the "Hole size" setting,
 * relative to the original Curvytron holes (which were too easy to go through)
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.defaultHoleFactor = 0.7;

/**
 * Game modes
 *
 * sizeFactor scales the map on top of the "Map size" setting.
 * excludedBonuses never spawn in that mode.
 *
 * @type {Object}
 */
BaseRoomConfig.prototype.modes = {
    classic: {
        name: 'Classic',
        description: 'The original: last curve standing scores, first to the victory score wins.',
        sizeFactor: 1,
        excludedBonuses: []
    },
    royale: {
        name: 'Battle Royale',
        description: 'One life, a big map and a shrinking safe zone. Stay inside or the storm gets you.',
        sizeFactor: 1.6,
        excludedBonuses: ['BonusGameBorderless', 'BonusGameClosingWalls']
    },
    potato: {
        name: 'Hot Potato',
        description: 'One curve carries a ticking bomb and moves faster. Touch heads to pass it on before it blows.',
        sizeFactor: 0.85,
        excludedBonuses: []
    },
    blackhole: {
        name: 'Black Hole',
        description: 'A growing black hole in the middle bends every curve towards it and eats everything it touches.',
        sizeFactor: 1.1,
        excludedBonuses: []
    },
    swap: {
        name: 'Body Swap',
        description: 'Every few seconds all living curves swap places. Watch the warning and get ready to steer.',
        sizeFactor: 1,
        excludedBonuses: []
    },
    roulette: {
        name: 'Roulette',
        description: 'A surprise every round: Classic, Hot Potato, Black Hole or Body Swap, picked at random and announced before the countdown ends.',
        sizeFactor: 1,
        excludedBonuses: []
    }
};

/**
 * Modes that Roulette picks from
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.roulettePool = ['classic', 'potato', 'blackhole', 'swap'];

/**
 * Default mode
 *
 * @type {String}
 */
BaseRoomConfig.prototype.defaultMode = 'classic';

/**
 * Bonuses only available with the Extended Arcade option
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.arcadeBonuses = [
    'BonusSelfBomb',
    'BonusEnemyHide',
    'BonusEnemyCheese',
    'BonusEnemyDrunk',
    'BonusGameClosingWalls',
    'BonusGameBubbles'
];

/**
 * Set game mode
 *
 * @param {String} mode
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setMode = function(mode)
{
    if (!this.modes.hasOwnProperty(mode)) { return false; }

    this.mode = mode;

    return true;
};

/**
 * Get game mode
 *
 * @return {String}
 */
BaseRoomConfig.prototype.getMode = function()
{
    return this.modes.hasOwnProperty(this.mode) ? this.mode : this.defaultMode;
};

/**
 * Set Extended Arcade
 *
 * @param {Boolean} arcade
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setArcade = function(arcade)
{
    this.arcade = arcade ? true : false;

    return true;
};

/**
 * Is this bonus an Extended Arcade bonus?
 *
 * @param {String} bonus
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.isArcadeBonus = function(bonus)
{
    return this.arcadeBonuses.indexOf(bonus) >= 0;
};

/**
 * Can this bonus spawn with the current mode and options?
 *
 * @param {String} bonus
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.isBonusAvailable = function(bonus)
{
    if (!this.arcade && this.isArcadeBonus(bonus)) {
        return false;
    }

    if (this.planet && this.planetExcludedBonuses.indexOf(bonus) >= 0) {
        return false;
    }

    return this.modes[this.getMode()].excludedBonuses.indexOf(bonus) < 0;
};

/**
 * Map size multiplier from the "Map size" setting and the game mode
 *
 * The setting goes from -1 (half size) through 0 (classic size) to 1 (three times).
 *
 * @return {Number}
 */
BaseRoomConfig.prototype.getMapSizeFactor = function()
{
    var value  = this.variables.mapSize || 0,
        factor = value >= 0 ? 1 + 2 * value : 1 + 0.5 * value;

    return factor * this.modes[this.getMode()].sizeFactor;
};

/**
 * Hole size multiplier from the "Hole size" setting
 *
 * -1 means no holes at all, 0 is the default (x0.7 of the original Curvytron holes), 1 is x1.6.
 *
 * @return {Number}
 */
BaseRoomConfig.prototype.getHoleSizeFactor = function()
{
    var value = this.variables.holeSize || 0;

    if (value <= -1) { return 0; }

    return value >= 0 ?
        this.defaultHoleFactor + 0.9 * value :
        this.defaultHoleFactor * (1 + value);
};

/**
 * Set OG look (visual emulation of the original Achtung, die Kurve)
 *
 * @param {Boolean} og
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setOg = function(og)
{
    this.og = og ? true : false;

    return true;
};

/**
 * Power-ups that make no sense on a planet (it has no borders)
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.planetExcludedBonuses = ['BonusGameBorderless'];

/**
 * Extras that work on a planet. The others need flat map edges or 2D drawing.
 *
 * @type {Array}
 */
BaseRoomConfig.prototype.planetExperiments = ['shield', 'killcredit', 'awards', 'jump'];

/**
 * Set the world: Planet (a 3D sphere) or the flat map
 *
 * @param {Boolean} planet
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setPlanet = function(planet)
{
    this.planet = planet ? true : false;

    return true;
};

/**
 * Does this extra work in the current world?
 *
 * @param {String} name
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.isExperimentAvailable = function(name)
{
    return !this.planet || this.planetExperiments.indexOf(name) >= 0;
};

/**
 * Set max score
 *
 * @param {Number} maxScore
 */
BaseRoomConfig.prototype.setMaxScore = function(maxScore)
{
    maxScore = parseInt(maxScore, 10);

    this.maxScore = maxScore ? maxScore : null;

    return true;
};

/**
 * Variable exists
 *
 * @param {String} variable
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.variableExists = function(variable)
{
    return typeof(this.variables[variable]) !== 'undefined';
};

/**
 * Set variable
 *
 * @param {String} variable
 * @param {Float} value
 */
BaseRoomConfig.prototype.setVariable = function(variable, value)
{
    if (!this.variableExists(variable)) { return false; }

    value = parseFloat(value);

    if (-1 > value || value > 1 ) { return false; }

    this.variables[variable] = value;

    return true;
};

/**
 * Get variable
 *
 * @param {String} variable
 *
 * @return {Float}
 */
BaseRoomConfig.prototype.getVariable = function(variable)
{
    if (!this.variableExists(variable)) { return; }

    return this.variables[variable];
};

/**
 * Bonus exists
 *
 * @param {String} bonus
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.bonusExists = function(bonus)
{
    return typeof(this.bonuses[bonus]) !== 'undefined';
};

/**
 * Toggle bonus
 *
 * @param {String} bonus
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.toggleBonus = function(bonus)
{
    if (!this.bonusExists(bonus)) { return false; }

    this.bonuses[bonus] = !this.bonuses[bonus];

    return true;
};

/**
 * Get bonus value
 *
 * @param {String} bonus
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.getBonus = function(bonus)
{
    if (!this.bonusExists(bonus)) { return; }

    return this.bonuses[bonus];
};

/**
 * Set bonus value
 *
 * @param {String} bonus
 * @param {Boolean} value
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setBonus = function(bonus, value)
{
    if (!this.bonusExists(bonus)) { return; }

    this.bonuses[bonus] = value ? true : false;
};

/**
 * Get max score
 *
 * @return {Number}
 */
BaseRoomConfig.prototype.getMaxScore = function()
{
    return this.maxScore ? this.maxScore : this.getDefaultMaxScore();
};

/**
 * Get max score
 *
 * @param {Number} players
 *
 * @return {Number}
 */
BaseRoomConfig.prototype.getDefaultMaxScore = function()
{
    return Math.max(1, (this.room.players.count() - 1) * 10);
};

/**
 * Authorise joinning the room
 *
 * @param {String} password
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.allow = function(password)
{
    return this.open || this.password === password;
};

/**
 * Generate password
 *
 * @return {String}
 */
BaseRoomConfig.prototype.generatePassword = function()
{
    var password = '';

    for (var i = 0; i < this.passwordLength; i++) {
        password += Math.ceil(Math.random() * 9).toString();
    }

    return password;
};

/**
 * Serialize
 *
 * @return {Object}
 */
BaseRoomConfig.prototype.serialize = function()
{
    return {
        maxScore: this.maxScore,
        variables: this.variables,
        bonuses: this.bonuses,
        mode: this.mode,
        arcade: this.arcade,
        og: this.og,
        planet: this.planet,
        experiments: this.experiments,
        open: this.open,
        password: this.password
    };
};
