/**
 * Base Avatar
 *
 * @param {Player} player
 */
function BaseAvatar(player)
{
    EventEmitter.call(this);

    this.id              = player.id;
    this.name            = player.name;
    this.color           = player.color;
    this.player          = player;
    this.x               = 0;
    this.y               = 0;
    this.trail           = new Trail(this);
    this.bonusStack      = new BonusStack(this);
    this.angle           = 0;
    this.velocityX       = 0;
    this.velocityY       = 0;
    this.angularVelocity = 0;
    this.alive           = true;
    this.printing        = false;
    this.score           = 0;
    this.roundScore      = 0;
    this.ready           = false;
    this.present         = true;

    // useless too? this.updateVelocities();
}

BaseAvatar.prototype = Object.create(EventEmitter.prototype);
BaseAvatar.prototype.constructor = BaseAvatar;

/**
 * Movement velocity (units/s): Achtung's 90 px/s
 *
 * @type {Number}
 */
BaseAvatar.prototype.velocity = Achtung.toUnits(Achtung.speed);

/**
 * Turn velocity (radians/ms): Achtung's 35 px turning circle, 90/35 = 2.57 radians a second
 *
 * @type {Float}
 */
BaseAvatar.prototype.angularVelocityBase = Achtung.speed / Achtung.turnRadius / 1000;

/**
 * Radius: half of Achtung's 6 px line
 *
 * @type {Number}
 */
BaseAvatar.prototype.radius = Achtung.toUnits(Achtung.lineWidth / 2);

/**
 * Number of trail points that don't kill the player
 *
 * @type {Number}
 */
BaseAvatar.prototype.trailLatency = 3;

/**
 * Inverted controls
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.inverse = false;

/**
 * Invincible
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.invincible = false;

/**
 * Trail hidden (Extended Arcade)
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.hidden = false;

/**
 * Cheese effects stacked: trail full of holes (Extended Arcade)
 *
 * @type {Number}
 */
BaseAvatar.prototype.cheese = 0;

/**
 * Extra speed from game modes (Hot Potato)
 *
 * @type {Number}
 */
BaseAvatar.prototype.potatoBoost = 0;

/**
 * Time spent outside the safe zone (ms)
 *
 * @type {Number}
 */
BaseAvatar.prototype.stormTime = 0;

/**
 * Time left without collisions (ms)
 *
 * @type {Number}
 */
BaseAvatar.prototype.graceTime = 0;

/**
 * Type of tunrn: round or straight
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.directionInLoop = true;

/**
 * Speed multiplier from Flash power-ups (x2 or /2 each)
 *
 * @type {Number}
 */
BaseAvatar.prototype.speedFactor = 1;

/**
 * Turning circle multiplier from Flash power-ups (x1.5 or /1.5 each)
 *
 * @type {Number}
 */
BaseAvatar.prototype.turnFactor = 1;

/**
 * Velocity before Flash speed power-ups (null: the default)
 *
 * @type {Number|null}
 */
BaseAvatar.prototype.plainVelocity = null;

/**
 * Goes through walls on its own (Flash Tunnel power-up)
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.borderless = false;

/**
 * Turns in right angles (Square power-up): the Flash game draws a square head
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.square = false;

/**
 * Goes through walls (Tunnel power-up): the Flash game makes the head blink
 *
 * @type {Boolean}
 */
BaseAvatar.prototype.tunnel = false;

/**
 * Equal
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
BaseAvatar.prototype.equal = function(avatar)
{
    return this.id === avatar.id;
};

/**
 * Set Point
 *
 * @param {Float} x
 * @param {Float} y
 */
BaseAvatar.prototype.setPosition = function(x, y)
{
    this.x = x;
    this.y = y;
};

/**
 * Add point
 *
 * @param {Float} x
 * @param {Float} y
 */
BaseAvatar.prototype.addPoint = function(x, y)
{
    this.trail.addPoint(x, y);
};

/**
 * Update angular velocity
 *
 * @param {Number} factor
 */
BaseAvatar.prototype.updateAngularVelocity = function(factor)
{
    if (typeof(factor) === 'undefined') {
        if (this.angularVelocity === 0) { return; }
        factor = (this.angularVelocity > 0 ? 1 : -1) * (this.inverse ? -1 : 1);
    }

    this.setAngularVelocity(factor * this.angularVelocityBase * (this.inverse ? -1 : 1));
};

/**
 * Set angular velocity
 *
 * @param {Float} angularVelocity
 */
BaseAvatar.prototype.setAngularVelocity = function(angularVelocity)
{
    this.angularVelocity = angularVelocity;
};

/**
 * Set angle
 *
 * @param {Float} angle
 */
BaseAvatar.prototype.setAngle = function(angle)
{
    if (this.angle !== angle) {
        this.angle = angle;
        this.updateVelocities();
    }
};

/**
 * Update
 *
 * @param {Number} step
 */
BaseAvatar.prototype.update = function(step) {};

/**
 * Add angle
 *
 * @param {Number} step
 */
BaseAvatar.prototype.updateAngle = function(step)
{
    var direction;

    this.squareDistance += Math.sqrt(this.velocityX * this.velocityX + this.velocityY * this.velocityY) * step;

    if (this.angularVelocity) {
        if (this.directionInLoop) {
            this.setAngle(this.angle + this.angularVelocity * step);
        } else {
            direction = this.angularVelocity > 0 ? 1 : -1;

            // Like the Flash game: a second right angle the same way waits until the curve
            // has cleared its own line, so a quick double tap can't fold it back into itself
            if (direction !== this.squareDirection || this.squareDistance >= this.getSquareCooldown()) {
                this.setAngle(this.angle + this.angularVelocity);
                this.squareDirection = direction;
                this.squareDistance  = 0;
            }

            this.updateAngularVelocity(0);
        }
    }
};

/**
 * Square: the way a curve goes before it can turn the same way again.
 * Flash needs more than ceil(width / step) frames, at its 25 fps step.
 *
 * @return {Number}
 */
BaseAvatar.prototype.getSquareCooldown = function()
{
    var step = this.velocity / Achtung.fps;

    return (Math.ceil(this.radius * 2 / step - 1e-9) + 1) * step - 1e-9;
};

/**
 * Square: last right angle direction, and the way gone since
 *
 * @type {Number}
 */
BaseAvatar.prototype.squareDirection = 0;
BaseAvatar.prototype.squareDistance  = Infinity;

/**
 * Update position
 *
 * @param {Number} step
 */
BaseAvatar.prototype.updatePosition = function(step)
{
    this.setPosition(
        this.x + this.velocityX * step,
        this.y + this.velocityY * step
    );
};

/**
 * Set velocity
 *
 * @param {Number} step
 */
BaseAvatar.prototype.setVelocity = function(velocity)
{
    velocity = Math.max(velocity, BaseAvatar.prototype.velocity/16);

    if (this.velocity !== velocity) {
        this.velocity = velocity;
        this.updateVelocities();
    }
};

/**
 * Update velocities
 */
BaseAvatar.prototype.updateVelocities = function()
{
    var velocity = this.velocity/1000;

    this.velocityX = Math.cos(this.angle) * velocity;
    this.velocityY = Math.sin(this.angle) * velocity;

    this.updateBaseAngularVelocity();
};

/**
 * Update base angular velocity
 */
BaseAvatar.prototype.updateBaseAngularVelocity = function()
{
    if (this.directionInLoop) {
        // Achtung: the curve turns speed / turning radius radians a second, so a faster curve turns
        // as fast in angle per distance, and a wider turning circle turns slower
        var ratio = this.velocity / BaseAvatar.prototype.velocity;
        this.angularVelocityBase = ratio * BaseAvatar.prototype.angularVelocityBase / this.turnFactor;
        this.updateAngularVelocity();
    } else {
        // Square turns: a right angle per key press
        this.angularVelocityBase = Math.PI / 2;
    }
};

/**
 * Set the turning circle multiplier
 *
 * @param {Number} turnFactor
 */
BaseAvatar.prototype.setTurnFactor = function(turnFactor)
{
    if (this.turnFactor !== turnFactor) {
        this.turnFactor = turnFactor;
        this.updateBaseAngularVelocity();
    }
};

/**
 * Set radius
 *
 * @param {Number} radius
 */
BaseAvatar.prototype.setRadius = function(radius)
{
    this.radius = Math.max(radius, BaseAvatar.prototype.radius/8);
};

/**
 * Set inverse: a turn in progress (key held) flips at once
 *
 * @param {Boolean} inverse
 */
BaseAvatar.prototype.setInverse = function(inverse)
{
    inverse = inverse ? true : false;

    if (this.inverse !== inverse) {
        this.inverse = inverse;

        if (this.angularVelocity !== 0) {
            this.setAngularVelocity(-this.angularVelocity);
        }
    }
};

/**
 * Set invincible
 *
 * @param {Number} invincible
 */
BaseAvatar.prototype.setHidden = function(hidden)
{
    this.hidden = hidden ? true : false;
};

/**
 * Set invincible
 *
 * @param {Number} invincible
 */
BaseAvatar.prototype.setInvincible = function(invincible)
{
    this.invincible = invincible ? true : false;
};

/**
 * Get distance
 *
 * @param {Number} fromX
 * @param {Number} fromY
 * @param {Number} toX
 * @param {Number} toY
 *
 * @return {Number}
 */
BaseAvatar.prototype.getDistance = function(fromX, fromY, toX, toY)
{
    return Math.sqrt(Math.pow(fromX - toX, 2) + Math.pow(fromY - toY, 2));
};

/**
 * Die
 */
BaseAvatar.prototype.die = function()
{
    this.bonusStack.clear();
    this.alive = false;
    this.addPoint(this.x, this.y);
};

/**
 * Set printing
 *
 * @param {Boolean} printing
 */
BaseAvatar.prototype.setPrinting = function(printing)
{
    printing = printing ? true : false;

    if (this.printing !== printing) {
        this.printing = printing;

        this.addPoint(this.x, this.y, true);

        if (!this.printing) {
            this.trail.clear();
        }
    }
};

/**
 * This score
 *
 * @param {Number} score
 */
BaseAvatar.prototype.addScore = function(score)
{
    this.setRoundScore(this.roundScore + score);
};

/**
 * Resolve score
 *
 * @param {Number} score
 */
BaseAvatar.prototype.resolveScore = function()
{
    this.setScore(this.score + this.roundScore);
    this.roundScore = 0;
};

/**
 * This round score
 *
 * @param {Number} score
 */
BaseAvatar.prototype.setRoundScore = function(score)
{
    this.roundScore = score;
};

/**
 * This score
 *
 * @param {Number} score
 */
BaseAvatar.prototype.setScore = function(score)
{
    this.score = score;
};

/**
 * Set color
 *
 * @param {Number} color
 */
BaseAvatar.prototype.setColor = function(color)
{
    this.color = color;
};

/**
 * Clear
 */
BaseAvatar.prototype.clear = function()
{
    this.bonusStack.clear();

    this.x                   = this.radius;
    this.y                   = this.radius;
    this.angle               = 0;
    this.velocityX           = 0;
    this.velocityY           = 0;
    this.angularVelocity     = 0;
    this.roundScore          = 0;
    this.velocity            = BaseAvatar.prototype.velocity;
    this.alive               = true;
    this.printing            = false;
    this.color               = this.player.color;
    this.radius              = BaseAvatar.prototype.radius;
    this.inverse             = BaseAvatar.prototype.inverse;
    this.invincible          = BaseAvatar.prototype.invincible;
    this.hidden              = BaseAvatar.prototype.hidden;
    this.cheese              = BaseAvatar.prototype.cheese;
    this.potatoBoost         = BaseAvatar.prototype.potatoBoost;
    this.stormTime           = BaseAvatar.prototype.stormTime;
    this.graceTime           = BaseAvatar.prototype.graceTime;
    this.directionInLoop     = BaseAvatar.prototype.directionInLoop;
    this.angularVelocityBase = BaseAvatar.prototype.angularVelocityBase;
    this.speedFactor         = BaseAvatar.prototype.speedFactor;
    this.turnFactor          = BaseAvatar.prototype.turnFactor;
    this.plainVelocity       = BaseAvatar.prototype.plainVelocity;
    this.borderless          = BaseAvatar.prototype.borderless;
    this.square              = BaseAvatar.prototype.square;
    this.tunnel              = BaseAvatar.prototype.tunnel;
    this.squareDirection     = BaseAvatar.prototype.squareDirection;
    this.squareDistance      = BaseAvatar.prototype.squareDistance;

    if (this.body) {
        this.body.radius = BaseAvatar.prototype.radius;
    }

    // useless? this.updateVelocities();
};

/**
 * Destroy
 */
BaseAvatar.prototype.destroy = function()
{
    this.clear();
    this.present = false;
    this.alive   = false;
};

/**
 * Serialize
 *
 * @return {Object}
 */
BaseAvatar.prototype.serialize = function()
{
    return {
        id: this.id,
        name: this.name,
        color: this.color,
        score: this.score
    };
};
