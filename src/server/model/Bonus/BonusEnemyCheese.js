/**
 * Cheese: your opponents' trails get full of holes
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyCheese(x, y)
{
    BonusEnemy.call(this, x, y);
}

BonusEnemyCheese.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyCheese.prototype.constructor = BonusEnemyCheese;

/**
 * Duration
 *
 * @type {Number}
 */
BonusEnemyCheese.prototype.duration = 6000;

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyCheese.prototype.getEffects = function()
{
    return [['cheese', 1]];
};
