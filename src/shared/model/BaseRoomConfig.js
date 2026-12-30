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
    this.maxPlayers = null;
    this.mode     = 'classic';
    this.arcade   = false;
    this.look     = this.defaultLook;
    this.ranked   = false;

    this.experiments = this.getDefaultExperiments();

    this.variables = {
        bonusRate: 0,
        mapSize: this.defaultMapSize,
        holeSize: 0,
        potatoHunt: 1,
        potatoBlast: 1,
        swapPreview: 1,
        swapSpeedUp: 1,
        royaleFastStorm: 1,
        royaleLoot: 1,
        royaleRedeploy: 1
    };

    this.bonuses  = {};

    // The 15 power-ups of the Flash Achtung first, then Curvytron's
    for (var i = 0; i < Achtung.powerUps.length; i++) {
        this.bonuses[Achtung.powerUps[i].bonus] = true;
    }

    var curvytron = {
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
        BonusGameClosingWalls: true,
        BonusGameBubbles: true
    };

    for (var bonus in curvytron) {
        if (curvytron.hasOwnProperty(bonus)) {
            this.bonuses[bonus] = curvytron[bonus];
        }
    }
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
 * Longest password the host can choose
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.passwordMaxLength = 20;

/**
 * Highest player limit the host can set
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.playersLimit = 99;

/**
 * Default "Map size" setting: x1.2 of the original Curvytron map
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.defaultMapSize = 0;

/**
 * Hole size at the middle of the "Hole size" setting: exactly Achtung's holes
 *
 * @type {Number}
 */
BaseRoomConfig.prototype.defaultHoleFactor = 1;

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
        description: 'Achtung, die Kurve: every death gives +1 to every curve still alive. First to 10 points per opponent wins, by 2 clear points.',
        sizeFactor: 1,
        excludedBonuses: []
    },
    royale: {
        name: 'Battle Royale',
        description: 'One life, a big map and a shrinking safe zone. Stay inside or the storm gets you.',
        sizeFactor: 1.6,
        excludedBonuses: ['BonusGameBorderless', 'BonusGameClosingWalls', 'BonusGameFlashBorderless', 'BonusSelfFlashTunnel'],
        rules: {
            royaleFastStorm: {name: 'Fast storm', description: 'The zone starts closing after 10s and the whole storm lasts about 2 minutes.'},
            royaleLoot: {name: 'Loot in next zone', description: 'Power-ups only drop inside the next zone, so the loot is where the storm is heading.'},
            royaleRedeploy: {name: 'Redeploy', description: 'Die in the first 30s and you come back once, 4s later, on the zone edge.'}
        }
    },
    potato: {
        name: 'Hot Potato',
        description: 'One curve carries a ticking bomb that drags it towards the nearest rival. Touch heads to pass it on before it blows.',
        sizeFactor: 0.85,
        excludedBonuses: [],
        rules: {
            potatoHunt: {name: 'Bomb hunts', description: 'The carrier is pulled towards the nearest rival, and a tether shows who is hunted. Each blast makes the next fuse shorter.'},
            potatoBlast: {name: 'Blast hits bystanders', description: 'The explosion kills everyone near the carrier, not just the carrier.'}
        }
    },
    blackhole: {
        name: 'Black Hole',
        description: 'A growing black hole in the middle bends every curve towards it and eats everything it touches.',
        sizeFactor: 1.1,
        excludedBonuses: []
    },
    swap: {
        name: 'Body Swap',
        description: 'Every few seconds all living curves swap places. Arrows show who gets which body, so leave yours in a trap.',
        sizeFactor: 1,
        excludedBonuses: [],
        rules: {
            swapPreview: {name: 'Show swap targets', description: 'Arrows show who takes over which body before each swap. Crash within 3s of a swap and the body\'s last owner gets the kill.'},
            swapSpeedUp: {name: 'Swaps speed up', description: 'Each swap comes 1.5s sooner than the last, down to every 5s.'}
        }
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
 * Is a mode rule switched on?
 *
 * @param {String} rule
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.isRuleOn = function(rule)
{
    return this.variables[rule] > 0;
};

/**
 * Switchable rules of the current mode
 *
 * @return {Array}
 */
BaseRoomConfig.prototype.getModeRules = function()
{
    var mode  = this.modes[this.getMode()],
        rules = mode.rules || {},
        list  = mode.ruleList;

    if (list) { return list; }

    list = mode.ruleList = [];

    for (var id in rules) {
        if (rules.hasOwnProperty(id)) {
            list.push({id: id, name: rules[id].name, description: rules[id].description});
        }
    }

    return list;
};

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
 * -1 means no holes at all, 0 is the default (Achtung's holes), 1 is x1.9.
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
 * Looks, in display order
 *
 * @type {Object}
 */
BaseRoomConfig.prototype.looks = {
    flash: {name: 'Achtung (Flash)', description: 'The smooth Flash Achtung, die Kurve: black field, yellow frame, yellow dot heads, flat line ends.'},
    curvytron: {name: 'Curvytron', description: 'The Curvytron look: grey field, round coloured heads and explosions.'}
};

/**
 * Default look
 *
 * @type {String}
 */
BaseRoomConfig.prototype.defaultLook = 'flash';

/**
 * Set the look
 *
 * @param {String} look
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setLook = function(look)
{
    if (!this.looks.hasOwnProperty(look)) { return false; }

    this.look = look;

    return true;
};

/**
 * Get the look
 *
 * @return {String}
 */
BaseRoomConfig.prototype.getLook = function()
{
    return this.looks.hasOwnProperty(this.look) ? this.look : this.defaultLook;
};

/**
 * Looks for the settings view
 *
 * @return {Array}
 */
BaseRoomConfig.prototype.getLookList = function()
{
    if (!this.lookList) {
        this.lookList = [];

        for (var id in this.looks) {
            if (this.looks.hasOwnProperty(id)) {
                this.lookList.push({id: id, name: this.looks[id].name, description: this.looks[id].description});
            }
        }
    }

    return this.lookList;
};

/**
 * Ranked: the rules everyone's rating is earned with. They are the same in every ranked room.
 *
 * @type {String}
 */
BaseRoomConfig.prototype.rankedPreset = 'achtung';

/**
 * Switch ranked on (this sets and locks the rules) or off
 *
 * @param {Boolean} ranked
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setRanked = function(ranked)
{
    this.ranked = ranked ? true : false;

    if (this.ranked) {
        this.applyNightPreset(this.rankedPreset);
        this.setMaxScore(null);
    }

    return true;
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
 * Set the player limit (nothing or 0: no limit)
 *
 * @param {Number} maxPlayers
 *
 * @return {Boolean}
 */
BaseRoomConfig.prototype.setMaxPlayers = function(maxPlayers)
{
    maxPlayers = parseInt(maxPlayers, 10);

    this.maxPlayers = maxPlayers > 0 ? Math.min(maxPlayers, this.playersLimit) : null;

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
    return this.open || this.password === this.cleanPassword(password);
};

/**
 * Clean a password typed by someone
 *
 * @param {String} password
 *
 * @return {String|null} null when there is nothing usable
 */
BaseRoomConfig.prototype.cleanPassword = function(password)
{
    return typeof(password) === 'string' ? password.trim().substr(0, this.passwordMaxLength).trim() || null : null;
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
        look: this.getLook(),
        ranked: this.ranked,
        experiments: this.experiments,
        open: this.open,
        password: this.password,
        maxPlayers: this.maxPlayers
    };
};
