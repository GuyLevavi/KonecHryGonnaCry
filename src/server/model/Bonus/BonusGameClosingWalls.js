/**
 * Closing walls: the arena closes in for a while, then opens again
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusGameClosingWalls(x, y, z)
{
    BonusGame.call(this, x, y, z);
}

BonusGameClosingWalls.prototype = Object.create(BonusGame.prototype);
BonusGameClosingWalls.prototype.constructor = BonusGameClosingWalls;

/**
 * Duration
 *
 * @type {Number}
 */
BonusGameClosingWalls.prototype.duration = 0;

/**
 * Probability
 *
 * @type {Number}
 */
BonusGameClosingWalls.prototype.probability = 0.6;

/**
 * On
 */
BonusGameClosingWalls.prototype.on = function()
{
    if (this.target && !this.target.zone) {
        this.target.setZone(this.target.planet ? PlanetZone.createClosingWalls(this.target.planet) : Zone.createClosingWalls(this.target.size));
    }
};

/**
 * Off
 */
BonusGameClosingWalls.prototype.off = function() {};
