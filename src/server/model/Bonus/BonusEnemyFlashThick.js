/**
 * Thick (Flash): the others' lines and holes are twice as wide
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyFlashThick(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyFlashThick.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyFlashThick.prototype.constructor = BonusEnemyFlashThick;

Achtung.powerUp(BonusEnemyFlashThick, 'BonusEnemyFlashThick');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyFlashThick.prototype.getEffects = function(avatar)
{
    return [['radius', 1]];
};
