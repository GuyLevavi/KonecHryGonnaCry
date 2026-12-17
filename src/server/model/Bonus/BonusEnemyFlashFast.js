/**
 * Fast (Flash): the others go twice as fast, with a 1.5x wider turning circle
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyFlashFast(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyFlashFast.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyFlashFast.prototype.constructor = BonusEnemyFlashFast;

Achtung.powerUp(BonusEnemyFlashFast, 'BonusEnemyFlashFast');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyFlashFast.prototype.getEffects = function(avatar)
{
    return [['speed', 1], ['turn', 1]];
};
