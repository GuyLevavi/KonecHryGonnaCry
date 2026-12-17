/**
 * Reverse (Flash): the others' left and right are swapped
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyFlashReverse(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyFlashReverse.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyFlashReverse.prototype.constructor = BonusEnemyFlashReverse;

Achtung.powerUp(BonusEnemyFlashReverse, 'BonusEnemyFlashReverse');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyFlashReverse.prototype.getEffects = function(avatar)
{
    return [['inverse', 1]];
};
