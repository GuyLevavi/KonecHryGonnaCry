/**
 * More (Flash): power-ups appear four times as often for a while
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusGameFlashMore(x, y)
{
    BonusGame.call(this, x, y);
}

BonusGameFlashMore.prototype = Object.create(BonusGame.prototype);
BonusGameFlashMore.prototype.constructor = BonusGameFlashMore;

Achtung.powerUp(BonusGameFlashMore, 'BonusGameFlashMore');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusGameFlashMore.prototype.getEffects = function(game)
{
    return [['morePowerUps', 1]];
};
