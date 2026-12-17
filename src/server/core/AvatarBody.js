/**
 * Avatar body
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Avatar} avatar
 */
function AvatarBody(x, y, avatar, fromX, fromY, angle)
{
    Body.call(this, x, y, avatar.radius, avatar);

    this.num   = avatar.bodyCount++;
    this.birth = new Date().getTime();

    // A piece of line: from the previous point to this one, as wide as the line, with flat ends.
    // A line that starts here (round start, after a hole) is a flat edge across the heading.
    // Without either, the body is a round dot (as Curvytron had it).
    if (typeof(fromX) === 'number') {
        this.setSegment(fromX, fromY, x, y, typeof(angle) === 'number' ? angle : avatar.angle);
    } else if (typeof(angle) === 'number') {
        this.setSegment(x, y, x, y, angle);
    }
}

AvatarBody.prototype = Object.create(Body.prototype);
AvatarBody.prototype.constructor = AvatarBody;

/**
 * The area a head swept in its last step: as wide as its line less a quarter pixel each side,
 * from where it was to where it is (Achtung's collision rectangle)
 *
 * @return {Object}
 */
AvatarBody.prototype.getBox = function()
{
    var fromX  = typeof(this.fromX) === 'number' ? this.fromX : this.x,
        fromY  = typeof(this.fromY) === 'number' ? this.fromY : this.y,
        length = Math.sqrt((this.x - fromX) * (this.x - fromX) + (this.y - fromY) * (this.y - fromY)),
        angle  = this.data.angle;

    return {
        x: (fromX + this.x) / 2,
        y: (fromY + this.y) / 2,
        ux: length > 1e-9 ? (this.x - fromX) / length : Math.cos(angle),
        uy: length > 1e-9 ? (this.y - fromY) / length : Math.sin(angle),
        hl: length / 2,
        hw: Math.max(this.radius - Achtung.toUnits(0.25), this.radius / 2)
    };
};

/**
 * Make this body a flat-ended piece of line from (fromX, fromY) to (x, y)
 *
 * @param {Number} fromX
 * @param {Number} fromY
 * @param {Number} x
 * @param {Number} y
 * @param {Number} angle Heading, for a piece of no length
 */
AvatarBody.prototype.setSegment = function(fromX, fromY, x, y, angle)
{
    var length = Math.sqrt((x - fromX) * (x - fromX) + (y - fromY) * (y - fromY));

    this.segment = true;
    this.halfLength = length / 2;
    this.centerX = (fromX + x) / 2;
    this.centerY = (fromY + y) / 2;
    this.axisX = length > 1e-9 ? (x - fromX) / length : Math.cos(angle);
    this.axisY = length > 1e-9 ? (y - fromY) / length : Math.sin(angle);
    // Reach from (x, y), for the islands: the whole piece fits in it
    this.extent = length + this.radius;
};

/**
 * Age considered old
 *
 * @type {Number}
 */
AvatarBody.prototype.oldAge = 2000;

/**
 * Match?
 *
 * @param {Body} body
 *
 * @return {Boolean}
 */
AvatarBody.prototype.match = function(body)
{
    if ((body instanceof AvatarBody) && this.data.equal(body.data)) {
        return body.num - this.num > this.data.trailLatency;
    }

    return true;
};

/**
 * Is old?
 *
 * @return {Boolean}
 */
AvatarBody.prototype.isOld = function()
{
    return new Date().getTime() - this.birth >= this.oldAge;
};

