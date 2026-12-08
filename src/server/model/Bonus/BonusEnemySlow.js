/**
 * Slow Enemy Bonus
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemySlow(x, y, z)
{
    BonusEnemy.call(this, x, y, z);
}

BonusEnemySlow.prototype = Object.create(BonusEnemy.prototype);
BonusEnemySlow.prototype.constructor = BonusEnemySlow;

/**
 * Get effects
 *
 * @param {Avatar} avatar
 *
 * @return {Array}
 */
BonusEnemySlow.prototype.getEffects = function(avatar)
{
    return [['velocity', -BaseAvatar.prototype.velocity/2]];
};
