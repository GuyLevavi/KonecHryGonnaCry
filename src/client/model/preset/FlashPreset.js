/**
 * Flash preset: the 15 power-ups of the Flash Achtung
 */
function FlashPreset ()
{
    Preset.call(this);
}

FlashPreset.prototype = Object.create(Preset.prototype);
FlashPreset.prototype.constructor = FlashPreset;

/**
 * Name
 *
 * @type {String}
 */
FlashPreset.prototype.name = 'Achtung';

/**
 * Bonuses
 *
 * @type {Array}
 */
FlashPreset.prototype.bonuses = BaseRoomConfig.prototype.flashBonuses;
