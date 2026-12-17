/**
 * Island
 *
 * @param {Number} id
 * @param {Number} size
 * @param {Number} x
 * @param {Number} y
 */
function Island(id, size, x, y)
{
    this.id     = id;
    this.size   = size;
    this.fromX  = x;
    this.fromY  = y;
    this.toX    = x + size;
    this.toY    = y + size;
    this.bodies = new Collection([], 'id');
}

/**
 * Add a body
 *
 * @param {Body} body
 */
Island.prototype.addBody = function(body)
{
    if (this.bodies.add(body)) {
        body.islands.add(this);
    }
};

/**
 * Remove a body
 *
 * @param {Body} body
 */
Island.prototype.removeBody = function(body)
{
    this.bodies.remove(body);
    body.islands.remove(this);
};

/**
 * Test if the given body position is free (doesn't collide with any other)
 *
 * @param {Body} body
 *
 * @return {Boolean}
 */
Island.prototype.testBody = function(body)
{
    return this.getBody(body) === null;
};

/**
 * Get collinding body for the given body
 *
 * @param {Body} body
 *
 * @return {Body|null}
 */
Island.prototype.getBody = function(body)
{
    if (this.bodyInBound(body, this.fromX, this.fromY, this.toX, this.toY)) {
        for (var i = this.bodies.items.length - 1; i >= 0; i--) {
            if (this.bodiesTouch(this.bodies.items[i], body)) {
                return this.bodies.items[i];
            }
        }
    }

    return null;
};

/**
 * Does the given bodies touch each other?
 *
 * @param {Body} bodyA
 * @param {Body} bodyB
 *
 * @return {Boolean}
 */
Island.prototype.bodiesTouch = function(bodyA, bodyB)
{
    var distance = this.getDistance(bodyA.x, bodyA.y, bodyB.x, bodyB.y);

    if (bodyB.head && bodyA instanceof AvatarBody) {
        return distance < Island.getExtent(bodyA) + Island.getExtent(bodyB) &&
            bodyA.match(bodyB) &&
            Island.headTouches(bodyA, bodyB);
    }

    return distance < bodyA.radius + bodyB.radius && bodyA.match(bodyB);
};

/**
 * Is point in bound?
 *
 * @param {Body} body
 * @param {Number} fromX
 * @param {Number} fromY
 * @param {Number} toX
 * @param {Number} toY
 *
 * @return {Boolean}
 */
Island.prototype.bodyInBound = function(body, fromX, fromY, toX, toY)
{
    var extent = Island.getExtent(body);

    return body.x + extent > fromX &&
           body.x - extent < toX   &&
           body.y + extent > fromY &&
           body.y - extent < toY;
};

/**
 * How far a body reaches from its point
 *
 * @param {Body} body
 *
 * @return {Number}
 */
Island.getExtent = function(body)
{
    return typeof(body.extent) === 'number' ? body.extent : body.radius;
};

/**
 * Does a moving head touch a piece of line? Like the Flash collision test: the area the head
 * swept this step (as wide as its line, less a quarter pixel each side) against the line's
 * drawn area (flat ends). Head-on, a curve dies when its centre reaches the other line's edge;
 * side by side, when the two lines' edges meet.
 *
 * @param {AvatarBody} line
 * @param {Body} head
 *
 * @return {Boolean}
 */
Island.headTouches = function(line, head)
{
    var a = head.getBox();

    if (line.segment) {
        return Island.boxesTouch(a, {
            x: line.centerX, y: line.centerY, ux: line.axisX, uy: line.axisY,
            hl: line.halfLength, hw: line.radius
        });
    }

    return Island.boxTouchesDisc(a, line.x, line.y, line.radius);
};

/**
 * Two oriented boxes overlap (separating axis test)
 *
 * @return {Boolean}
 */
Island.boxesTouch = function(a, b)
{
    var dx = b.x - a.x, dy = b.y - a.y,
        axes = [[a.ux, a.uy], [-a.uy, a.ux], [b.ux, b.uy], [-b.uy, b.ux]],
        i, ax, ay, ra, rb;

    for (i = 0; i < axes.length; i++) {
        ax = axes[i][0]; ay = axes[i][1];
        ra = a.hl * Math.abs(a.ux * ax + a.uy * ay) + a.hw * Math.abs(-a.uy * ax + a.ux * ay);
        rb = b.hl * Math.abs(b.ux * ax + b.uy * ay) + b.hw * Math.abs(-b.uy * ax + b.ux * ay);
        if (Math.abs(dx * ax + dy * ay) >= ra + rb) {
            return false;
        }
    }

    return true;
};

/**
 * An oriented box overlaps a disc
 *
 * @return {Boolean}
 */
Island.boxTouchesDisc = function(a, x, y, radius)
{
    var dx = x - a.x, dy = y - a.y,
        u  = dx * a.ux + dy * a.uy,
        v  = -dx * a.uy + dy * a.ux,
        cu = Math.max(-a.hl, Math.min(a.hl, u)),
        cv = Math.max(-a.hw, Math.min(a.hw, v));

    return (u - cu) * (u - cu) + (v - cv) * (v - cv) < radius * radius;
};

/**
 * Get distance between two points
 *
 * @param {Number} fromX
 * @param {Number} fromY
 * @param {Number} toX
 * @param {Number} toY
 *
 * @return {Number}
 */
Island.prototype.getDistance = function(fromX, fromY, toX, toY)
{
    return Math.sqrt(Math.pow(fromX - toX, 2) + Math.pow(fromY - toY, 2));
};

/**
 * Clear the island
 */
Island.prototype.clear = function()
{
    this.bodies.clear();
};
