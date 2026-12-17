/**
 * Slow (Flash): the others go half as fast, same turning circle
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyFlashSlow(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyFlashSlow.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyFlashSlow.prototype.constructor = BonusEnemyFlashSlow;

Achtung.powerUp(BonusEnemyFlashSlow, 'BonusEnemyFlashSlow');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyFlashSlow.prototype.getEffects = function(avatar)
{
    return [['speed', -1]];
};
