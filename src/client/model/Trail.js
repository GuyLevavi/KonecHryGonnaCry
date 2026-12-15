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
 * Distance tolerance
 *
 * @type {Number}
 */
Trail.prototype.tolerance = 1;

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

    if (lastX !== null && (Math.abs(lastX - x) > this.tolerance || Math.abs(lastY - y) > this.tolerance)) {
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
