/**
 * Tunnel (Flash): you go through the walls and come out on the other side
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashTunnel(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashTunnel.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashTunnel.prototype.constructor = BonusSelfFlashTunnel;

Achtung.powerUp(BonusSelfFlashTunnel, 'BonusSelfFlashTunnel');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashTunnel.prototype.getEffects = function(avatar)
{
    return [['borderless', 1]];
};
