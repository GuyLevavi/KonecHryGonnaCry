/**
 * Bonus
 *
 * @param {Number} x
 * @param {Number} y
 */
function Bonus(x, y, z)
{
    BaseBonus.call(this, x, y, z);

    this.body    = new Body(this.x, this.y, this.radius, this);
    this.body.z  = this.z;
    this.target  = null;
    this.timeout = null;
}

Bonus.prototype = Object.create(BaseBonus.prototype);
Bonus.prototype.constructor = Bonus;

/**
 * Apply bonus callback
 */
Bonus.prototype.applyTo = function(avatar, game)
{
    this.target = this.getTarget(avatar, game);

    if (this.duration) {
        this.timeout = setTimeout(this.off, this.duration);
    }

    this.on();
};
