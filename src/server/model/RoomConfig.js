/**
 * Room Configuration
 *
 * @param {Room} room
 */
function RoomConfig(room)
{
    BaseRoomConfig.call(this, room);

    // New rooms start on the faithful Achtung preset; everything stays editable
    this.applyNightPreset(this.defaultNightPreset);
}

RoomConfig.prototype = Object.create(BaseRoomConfig.prototype);
RoomConfig.prototype.constructor = RoomConfig;

/**
 * Preset applied to new rooms
 *
 * @type {String}
 */
RoomConfig.prototype.defaultNightPreset = 'achtung';

/**
 * Bonus types
 *
 * @type {Array}
 */
RoomConfig.prototype.bonusTypes = {
    BonusSelfFlashFast: BonusSelfFlashFast,
    BonusSelfFlashSlow: BonusSelfFlashSlow,
    BonusSelfFlashThin: BonusSelfFlashThin,
    BonusSelfFlashGhost: BonusSelfFlashGhost,
    BonusSelfFlashTunnel: BonusSelfFlashTunnel,
    BonusEnemyFlashSlow: BonusEnemyFlashSlow,
    BonusEnemyFlashThick: BonusEnemyFlashThick,
    BonusEnemyFlashReverse: BonusEnemyFlashReverse,
    BonusGameFlashBorderless: BonusGameFlashBorderless,
    BonusGameFlashClear: BonusGameFlashClear,
    BonusSelfFlashSquare: BonusSelfFlashSquare,
    BonusEnemyFlashSquare: BonusEnemyFlashSquare,
    BonusEnemyFlashFast: BonusEnemyFlashFast,
    BonusSelfFlashRandom: BonusSelfFlashRandom,
    BonusGameFlashMore: BonusGameFlashMore,
    BonusSelfSmall: BonusSelfSmall,
    BonusSelfSlow: BonusSelfSlow,
    BonusSelfFast: BonusSelfFast,
    BonusSelfMaster: BonusSelfMaster,
    BonusEnemySlow: BonusEnemySlow,
    BonusEnemyFast: BonusEnemyFast,
    BonusEnemyBig: BonusEnemyBig,
    BonusEnemyInverse: BonusEnemyInverse,
    BonusGameBorderless: BonusGameBorderless,
    BonusAllColor: BonusAllColor,
    BonusGameClear: BonusGameClear,
    BonusEnemyStraightAngle: BonusEnemyStraightAngle,
    BonusSelfBomb: BonusSelfBomb,
    BonusEnemyHide: BonusEnemyHide,
    BonusEnemyCheese: BonusEnemyCheese,
    BonusGameClosingWalls: BonusGameClosingWalls,
    BonusGameBubbles: BonusGameBubbles
};

// Random (Flash) hands out any of the 15 Flash power-ups
BonusSelfFlashRandom.types = RoomConfig.prototype.bonusTypes;

/**
 * Set open
 *
 * @param {Boolean} open
 */
RoomConfig.prototype.setOpen = function(open)
{
    if (this.open !== open) {
        this.open     = open;
        this.password = this.open ? null : this.generatePassword();

        this.emit('room:config:open', {room: this.room, open: this.open});

        return true;
    }

    return false;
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
        if (this.bonuses[bonus] && this.isBonusAvailable(bonus)) {
            bonuses.push(this.bonusTypes[bonus]);
        }
    }

    return bonuses;
};
