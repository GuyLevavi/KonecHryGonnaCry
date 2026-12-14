/**
 * Ghost (Flash): one long hole. You leave no line and pass through lines; walls still kill
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashGhost(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashGhost.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashGhost.prototype.constructor = BonusSelfFlashGhost;

Achtung.powerUp(BonusSelfFlashGhost, 'BonusSelfFlashGhost');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashGhost.prototype.getEffects = function(avatar)
{
    return [['invincible', true], ['printing', -1]];
};
