/**
 * Bubbles: five more bonuses pop at once
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusGameBubbles(x, y, z)
{
    BonusGame.call(this, x, y, z);
}

BonusGameBubbles.prototype = Object.create(BonusGame.prototype);
BonusGameBubbles.prototype.constructor = BonusGameBubbles;

/**
 * Duration
 *
 * @type {Number}
 */
BonusGameBubbles.prototype.duration = 0;

/**
 * How many bonuses pop
 *
 * @type {Number}
 */
BonusGameBubbles.prototype.amount = 5;

/**
 * On
 */
BonusGameBubbles.prototype.on = function()
{
    if (this.target && this.target.bonusManager) {
        for (var i = 0; i < this.amount; i++) {
            this.target.bonusManager.spawnRandom();
        }
    }
};

/**
 * Off
 */
BonusGameBubbles.prototype.off = function() {};
