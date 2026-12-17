/**
 * Trail
 */
function Trail(avatar)
{
    BaseTrail.call(this, avatar);

    this.clearAsked = false;
    this.queue      = [];
    this.nextFresh  = true;
    this.lastFresh  = true;
    this.joinPoint  = null;
    this.lastJoin   = null;
}

Trail.prototype = Object.create(BaseTrail.prototype);
Trail.prototype.constructor = Trail;

/**
 * Smallest distance between two points that counts as a jump (wrap through an open wall)
 *
 * @type {Number}
 */
Trail.prototype.tolerance = 1;

/**
 * Time of travel between two points that still counts as one line (ms). The server sends a
 * position every frame, so a fast curve (three Fast power-ups go 8 times the speed) moves
 * further than the fixed tolerance between two of them: that is still one line, not a jump.
 *
 * @type {Number}
 */
Trail.prototype.toleranceTime = 250;

/**
 * Distance between two points over which the line is cut
 *
 * @return {Number}
 */
Trail.prototype.getTolerance = function()
{
    return Math.max(this.tolerance, (this.avatar.velocity || 0) * this.toleranceTime / 1000);
};

/**
 * Get last segment
 *
 * @return {Array}
 */
Trail.prototype.getLastSegment = function()
{
    var length = this.points.length,
        points = null;

    if (length) {
        points = this.points.slice(0);

        this.lastFresh = this.nextFresh;
        this.nextFresh = false;
        // The point before this segment, so it can be joined round onto the line already drawn
        this.lastJoin  = this.lastFresh ? null : this.joinPoint;

        if (this.clearAsked) {
            this.nextFresh = true;
            this.joinPoint = null;
            BaseTrail.prototype.clear.call(this);
            for (var i = 0; i < this.queue.length; i++) {
                BaseTrail.prototype.addPoint.call(this, this.queue[i][0], this.queue[i][1]);
            }
            this.queue.length = 0;
            this.clearAsked   = false;
        } else if(length > 1) {
            this.joinPoint = this.points[length - 2];
            this.points.splice(0, length - 1);
        }
    }

    return points;
};

/**
 * Add point
 *
 * @param {Number} x
 * @param {Number} y
 */
Trail.prototype.addPoint = function(x, y)
{
    // After a jump (wrap through an open wall, or a new line after a hole) the
    // line restarts at the new point, and every point after it is kept
    var last   = this.queue.length ? this.queue[this.queue.length - 1] : null,
        lastX  = last ? last[0] : this.lastX,
        lastY  = last ? last[1] : this.lastY;

    var tolerance = this.getTolerance();

    if (lastX !== null && (Math.abs(lastX - x) > tolerance || Math.abs(lastY - y) > tolerance)) {
        this.clear();
        this.queue.length = 0;
        this.queue.push([x, y]);
    } else if (this.clearAsked) {
        this.queue.push([x, y]);
    } else {
        BaseTrail.prototype.addPoint.call(this, x, y);
    }
};

/**
 * Clear
 *
 * @param {Array} point
 */
Trail.prototype.clear = function()
{
    this.clearAsked = true;
};

/**
 * Forget everything right away (new round): nothing left over gets drawn
 */
Trail.prototype.reset = function()
{
    BaseTrail.prototype.clear.call(this);
    this.clearAsked   = false;
    this.queue.length = 0;
    this.nextFresh    = true;
    this.lastFresh    = true;
    this.joinPoint    = null;
    this.lastJoin     = null;
};
