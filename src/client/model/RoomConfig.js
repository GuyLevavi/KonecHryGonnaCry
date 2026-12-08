/**
 * Room Configuration
 *
 * @param {Room} room
 */
function RoomConfig(room)
{
    BaseRoomConfig.call(this, room);

    this.preset       = this.getDefaultPreset();
    this.customPreset = new CustomPreset();
}

RoomConfig.prototype = Object.create(BaseRoomConfig.prototype);
RoomConfig.prototype.constructor = RoomConfig;

/**
 * Bonus classes
 *
 * @type {Object}
 */
RoomConfig.prototype.bonusClasses = {
    BonusSelfSmall: 'bonus-self-small',
    BonusSelfSlow: 'bonus-self-slow',
    BonusSelfFast: 'bonus-self-fast',
    BonusSelfMaster: 'bonus-self-master',
    BonusEnemySlow: 'bonus-enemy-slow',
    BonusEnemyFast: 'bonus-enemy-fast',
    BonusEnemyBig: 'bonus-enemy-big',
    BonusEnemyInverse: 'bonus-enemy-inverse',
    BonusEnemyStraightAngle: 'bonus-enemy-straight-angle',
    BonusGameBorderless: 'bonus-game-borderless',
    BonusAllColor:'bonus-all-color',
    BonusGameClear: 'bonus-all-clear',
    BonusSelfBomb: 'bonus-self-bomb',
    BonusEnemyHide: 'bonus-enemy-hide',
    BonusEnemyCheese: 'bonus-enemy-cheese',
    BonusEnemyDrunk: 'bonus-enemy-drunk',
    BonusGameClosingWalls: 'bonus-game-closing-walls',
    BonusGameBubbles: 'bonus-game-bubbles'
};

/**
 * Bonus names, shown as tooltips
 *
 * @type {Object}
 */
RoomConfig.prototype.bonusNames = {
    BonusSelfSmall: 'Small: you get thinner',
    BonusSelfSlow: 'Slow: you slow down',
    BonusSelfFast: 'Fast: you speed up',
    BonusSelfMaster: 'Master: you fly over trails without leaving one',
    BonusEnemySlow: 'Slow: opponents slow down',
    BonusEnemyFast: 'Fast: opponents speed up',
    BonusEnemyBig: 'Big: opponents get fatter',
    BonusEnemyInverse: 'Inverse: opponents\' controls are swapped',
    BonusEnemyStraightAngle: 'Square: opponents turn at right angles',
    BonusGameBorderless: 'Borderless: walls wrap around',
    BonusAllColor: 'Color: everyone swaps colors',
    BonusGameClear: 'Clear: wipes every trail',
    BonusSelfBomb: 'Bomb: blows up every trail around you',
    BonusEnemyHide: 'Hide: opponents\' fresh trail fades out and only comes back 2 seconds later (still deadly)',
    BonusEnemyCheese: 'Cheese (chaos): punches holes all over opponents\' trails. They can escape through them too',
    BonusEnemyDrunk: 'Drunk: opponents steer late and sway around',
    BonusGameClosingWalls: 'Closing walls: the arena closes in for a while',
    BonusGameBubbles: 'Bubbles: five more bonuses pop at once'
};

/**
 * Variables names
 *
 * @type {Object}
 */
RoomConfig.prototype.variablesNames = {
    bonusRate: 'Bonus quantity',
    mapSize: 'Map size',
    holeSize: 'Hole size'
};

/**
 * Mode list for the room screen
 *
 * @return {Array}
 */
RoomConfig.prototype.getModeList = function()
{
    if (RoomConfig.modeList) {
        return RoomConfig.modeList;
    }

    var list = RoomConfig.modeList = [];

    for (var mode in this.modes) {
        if (this.modes.hasOwnProperty(mode)) {
            list.push({id: mode, name: this.modes[mode].name, description: this.modes[mode].description});
        }
    }

    return list;
};

/**
 * Current mode details
 *
 * @return {Object}
 */
RoomConfig.prototype.getModeInfo = function()
{
    return this.modes[this.getMode()];
};

/**
 * Map size label, as a multiplier of the classic size
 *
 * @return {String}
 */
RoomConfig.prototype.getMapSizeLabel = function()
{
    return '\u00d7' + (Math.round(this.getMapSizeFactor() * 10) / 10).toString();
};

/**
 * Hole size label, as a multiplier of the original Curvytron holes
 *
 * @return {String}
 */
RoomConfig.prototype.getHoleSizeLabel = function()
{
    var factor = this.getHoleSizeFactor();

    return factor > 0 ? '\u00d7' + (Math.round(factor * 100) / 100).toString() : 'no holes';
};

/**
 * Should this bonus show in the room screen?
 *
 * @param {String} bonus
 *
 * @return {Boolean}
 */
RoomConfig.prototype.isBonusVisible = function(bonus)
{
    if (this.planet && this.planetExcludedBonuses.indexOf(bonus) >= 0) {
        return false;
    }

    return this.arcade || !this.isArcadeBonus(bonus);
};

/**
 * Presets
 *
 * @type {Object}
 */
RoomConfig.prototype.presets = [
    new DefaultPreset(),
    new SpeedPreset(),
    new SizePreset(),
    new SoloPreset(),
    new EmptyPreset()
];

/**
 * Set open
 *
 * @param {String} open
 */
RoomConfig.prototype.setOpen = function(open)
{
    this.open = open;
};

/**
 * Set password
 *
 * @param {String} password
 */
RoomConfig.prototype.setPassword = function(password)
{
    this.password = password;
};

/**
 * Get available bonuses
 *
 * @return {Array}
 */
RoomConfig.prototype.getBonuses = function()
{
    var bonuses = [];

    for (var bonus in this.bonuses) {
        if (this.bonuses[bonus] && this.isBonusVisible(bonus)) {
            bonuses.push(bonus);
        }
    }

    return bonuses.sort();
};

/**
 * Set bonus value
 *
 * @param {String} bonus
 * @param {Boolean} value
 *
 * @return {Boolean}
 */
RoomConfig.prototype.setBonus = function(bonus, value)
{
    BaseRoomConfig.prototype.setBonus.call(this, bonus, value);
    this.checkPresets();
};

/**
 * Check preset
 */
RoomConfig.prototype.checkPresets = function()
{
    var bonuses = this.getBonuses(),
        preset;

    for (var i = this.presets.length - 1; i >= 0; i--) {
        preset = this.presets[i];
        if (this.bonusesMatch(preset.bonuses ? preset.bonuses.filter(this.isBonusVisible, this) : undefined, bonuses)) {
            this.preset = preset;

            return;
        }
    }

    this.preset = this.customPreset;
};

/**
 * Bonuses match
 *
 * @param {Array} listA
 * @param {Array} listB
 *
 * @return {Boolean}
 */
RoomConfig.prototype.bonusesMatch = function(listA, listB)
{
    if (typeof(listA) !== 'object' || typeof(listA) !== 'object') {
        return false;
    }

    return listA.length === listB.length && listA.sort().toString() === listB.sort().toString();
};

/**
 * IS default preset
 *
 * @return {Boolean}
 */
RoomConfig.prototype.isDefaultPreset = function()
{
    return this.preset === this.getDefaultPreset();
};

/**
 * Get default preset
 *
 * @return {Preset}
 */
RoomConfig.prototype.getDefaultPreset = function()
{
    return this.presets[0];
};

/**
 * Get custom preset
 *
 * @return {CustomPreset}
 */
RoomConfig.prototype.getCustomPreset = function()
{
    return this.customPreset;
};
