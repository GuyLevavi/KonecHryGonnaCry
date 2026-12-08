/**
 * Planet world: the curves drive on the surface of a sphere centred on the origin.
 *
 * Positions are 3D points (x, y, z) at distance `radius` from the centre.
 * A curve's direction is a unit "heading" vector (hx, hy, hz), tangent to the surface.
 * The sphere has the same surface area as the flat map of the same size,
 * so a Planet game is as crowded as a flat one.
 *
 * @param {Number} size Flat map size (BaseGame.getSize)
 */
function Planet(size)
{
    this.setSize(size);
}

/**
 * Set the flat map size this planet stands for
 *
 * @param {Number} size
 */
Planet.prototype.setSize = function(size)
{
    this.size   = size;
    this.radius = Planet.getRadius(size);
};

/**
 * Radius of a sphere with the same area as a square map of this size
 *
 * @param {Number} size
 *
 * @return {Number}
 */
Planet.getRadius = function(size)
{
    return size / (2 * Math.sqrt(Math.PI));
};

/**
 * Random point on the surface
 *
 * @return {Array} [x, y, z]
 */
Planet.prototype.getRandomPoint = function()
{
    var z = Math.random() * 2 - 1,
        t = Math.random() * Math.PI * 2,
        r = Math.sqrt(1 - z * z);

    return [r * Math.cos(t) * this.radius, z * this.radius, r * Math.sin(t) * this.radius];
};

/**
 * Random unit heading, tangent at the given point
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} z
 *
 * @return {Array} [hx, hy, hz]
 */
Planet.prototype.getRandomHeading = function(x, y, z)
{
    var u = this.normalize([x, y, z]),
        // Any vector not parallel to u, made tangent
        a = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
        e = this.normalize(this.cross(a, u)),
        n = this.cross(u, e),
        t = Math.random() * Math.PI * 2;

    return [
        e[0] * Math.cos(t) + n[0] * Math.sin(t),
        e[1] * Math.cos(t) + n[1] * Math.sin(t),
        e[2] * Math.cos(t) + n[2] * Math.sin(t)
    ];
};

/**
 * Move a point along its great circle
 *
 * Writes the new heading into `heading` and returns the new position.
 *
 * @param {Array} position [x, y, z]
 * @param {Array} heading [hx, hy, hz], updated in place
 * @param {Number} distance
 *
 * @return {Array} [x, y, z]
 */
Planet.prototype.advance = function(position, heading, distance)
{
    var r = this.radius,
        a = distance / r,
        c = Math.cos(a),
        s = Math.sin(a),
        u = [position[0] / r, position[1] / r, position[2] / r],
        nu = [u[0] * c + heading[0] * s, u[1] * c + heading[1] * s, u[2] * c + heading[2] * s],
        nh = [heading[0] * c - u[0] * s, heading[1] * c - u[1] * s, heading[2] * c - u[2] * s];

    nu = this.normalize(nu);
    nh = this.makeTangent(nh, nu);

    heading[0] = nh[0];
    heading[1] = nh[1];
    heading[2] = nh[2];

    return [nu[0] * r, nu[1] * r, nu[2] * r];
};

/**
 * Turn a heading around the surface normal (positive = to the left, seen from outside)
 *
 * @param {Array} position [x, y, z]
 * @param {Array} heading [hx, hy, hz], updated in place
 * @param {Number} angle
 */
Planet.prototype.turn = function(position, heading, angle)
{
    var u = this.normalize([position[0], position[1], position[2]]),
        l = this.cross(u, heading),
        c = Math.cos(angle),
        s = Math.sin(angle),
        h = this.makeTangent([
            heading[0] * c + l[0] * s,
            heading[1] * c + l[1] * s,
            heading[2] * c + l[2] * s
        ], u);

    heading[0] = h[0];
    heading[1] = h[1];
    heading[2] = h[2];
};

/**
 * Signed angle from a heading to the direction of a target point (positive = target on the left)
 *
 * @param {Array} position
 * @param {Array} heading
 * @param {Array} target
 *
 * @return {Number}
 */
Planet.prototype.getBearing = function(position, heading, target)
{
    var u = this.normalize([position[0], position[1], position[2]]),
        d = this.makeTangent([target[0], target[1], target[2]], u),
        l = this.cross(u, heading);

    return Math.atan2(this.dot(l, d), this.dot(heading, d));
};

/**
 * Distance along the surface between two points
 *
 * @return {Number}
 */
Planet.prototype.getDistance = function(ax, ay, az, bx, by, bz)
{
    var r2  = this.radius * this.radius,
        dot = (ax * bx + ay * by + az * bz) / r2;

    return this.radius * Math.acos(Math.max(-1, Math.min(1, dot)));
};

/**
 * Point between a and b along the great circle (t from 0 to 1)
 *
 * @param {Array} a
 * @param {Array} b
 * @param {Number} t
 *
 * @return {Array}
 */
Planet.prototype.slerp = function(a, b, t)
{
    var ua = this.normalize([a[0], a[1], a[2]]),
        ub = this.normalize([b[0], b[1], b[2]]),
        dot = Math.max(-1, Math.min(1, this.dot(ua, ub))),
        omega = Math.acos(dot),
        r = this.radius,
        sa, sb, so;

    if (omega < 1e-6) {
        return [ua[0] * r, ua[1] * r, ua[2] * r];
    }

    so = Math.sin(omega);
    sa = Math.sin((1 - t) * omega) / so;
    sb = Math.sin(t * omega) / so;

    return [(ua[0] * sa + ub[0] * sb) * r, (ua[1] * sa + ub[1] * sb) * r, (ua[2] * sa + ub[2] * sb) * r];
};

/**
 * Point at a surface distance from `from`, in a random direction
 *
 * @param {Array} from
 * @param {Number} distance
 *
 * @return {Array}
 */
Planet.prototype.getPointAround = function(from, distance)
{
    var heading = this.getRandomHeading(from[0], from[1], from[2]);

    return this.advance(from, heading, distance);
};

/**
 * Project a point onto the surface
 *
 * @param {Array} point
 *
 * @return {Array}
 */
Planet.prototype.project = function(point)
{
    var u = this.normalize([point[0], point[1], point[2]]);

    return [u[0] * this.radius, u[1] * this.radius, u[2] * this.radius];
};

Planet.prototype.dot = function(a, b)
{
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
};

Planet.prototype.cross = function(a, b)
{
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
};

Planet.prototype.normalize = function(v)
{
    var length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;

    v[0] /= length;
    v[1] /= length;
    v[2] /= length;

    return v;
};

/**
 * Remove the normal part of a vector and normalize it
 *
 * @param {Array} v
 * @param {Array} u Unit normal
 *
 * @return {Array}
 */
Planet.prototype.makeTangent = function(v, u)
{
    var d = this.dot(v, u);

    return this.normalize([v[0] - u[0] * d, v[1] - u[1] * d, v[2] - u[2] * d]);
};
