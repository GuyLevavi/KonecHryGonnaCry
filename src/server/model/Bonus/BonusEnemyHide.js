/**
 * Hide: your opponents' new trails are invisible for a while (they still kill)
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyHide(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyHide.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyHide.prototype.constructor = BonusEnemyHide;

/**
 * Duration
 *
 * @type {Number}
 */
BonusEnemyHide.prototype.duration = 4000;

/**
 * Probability
 *
 * @type {Number}
 */
BonusEnemyHide.prototype.probability = 0.7;

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyHide.prototype.getEffects = function()
{
    return [['hidden', 1]];
};
