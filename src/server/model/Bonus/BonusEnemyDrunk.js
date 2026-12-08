/**
 * Drunk: your opponents wobble around
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyDrunk(x, y, z)
{
    BonusEnemy.call(this, x, y, z);
}

BonusEnemyDrunk.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyDrunk.prototype.constructor = BonusEnemyDrunk;

/**
 * Duration
 *
 * @type {Number}
 */
BonusEnemyDrunk.prototype.duration = 5000;

/**
 * Probability
 *
 * @type {Number}
 */
BonusEnemyDrunk.prototype.probability = 0.8;

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyDrunk.prototype.getEffects = function()
{
    return [['drunk', 1]];
};
