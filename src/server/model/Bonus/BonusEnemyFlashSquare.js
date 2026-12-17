/**
 * Square (Flash): the others turn in 90 degree steps, one per key press
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyFlashSquare(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyFlashSquare.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyFlashSquare.prototype.constructor = BonusEnemyFlashSquare;

Achtung.powerUp(BonusEnemyFlashSquare, 'BonusEnemyFlashSquare');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyFlashSquare.prototype.getEffects = function(avatar)
{
    return [['directionInLoop', false]];
};
