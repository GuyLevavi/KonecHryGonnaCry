/**
 * Zone: a circular safe area that shrinks and drifts over time.
 *
 * The whole plan (every segment) is decided up front by the server and sent once,
 * so clients animate it on their own clock with no extra traffic.
 *
 * A segment is [fromX, fromY, fromRadius, toX, toY, toRadius, wait, shrink]:
 * the zone holds the "from" circle for `wait` ms, then moves to the "to" circle over `shrink` ms.
 *
 * @param {Array} segments
 * @param {Number} grace Time a curve may spend outside before dying (ms)
 * @param {Boolean} vanish Remove the zone once the last segment ends
 * @param {Number} elapsed
 */
function Zone(segments, grace, vanish, elapsed)
{
    this.segments = segments;
    this.grace    = typeof(grace) === 'number' ? grace : this.grace;
    this.vanish   = vanish ? true : false;
    this.elapsed  = elapsed || 0;
    this.done     = false;
    this.x        = segments[0][0];
    this.y        = segments[0][1];
    this.radius   = segments[0][2];
    this.nextX    = this.x;
    this.nextY    = this.y;
    this.nextRadius = this.radius;
    this.shrinking  = false;
    this.phaseLeft  = 0;
    this.index      = 0;

    this.compute();
}

/**
 * Default grace time outside the zone
 *
 * @type {Number}
 */
Zone.prototype.grace = 2000;

/**
 * Advance the zone
 *
 * @param {Number} step
 */
Zone.prototype.update = function(step)
{
    this.elapsed += step;
    this.compute();
};

/**
 * Compute the current circle from the elapsed time
 */
Zone.prototype.compute = function()
{
    var time = this.elapsed,
        segment, progress, i;

    for (i = 0; i < this.segments.length; i++) {
        segment = this.segments[i];

        if (time < segment[6] + segment[7]) {
            this.index      = i;
            this.nextX      = segment[3];
            this.nextY      = segment[4];
            this.nextRadius = segment[5];

            if (time < segment[6]) {
                this.shrinking = false;
                this.phaseLeft = segment[6] - time;
                this.setCircle(segment[0], segment[1], segment[2]);
            } else {
                progress = segment[7] > 0 ? (time - segment[6]) / segment[7] : 1;
                this.shrinking = true;
                this.phaseLeft = segment[6] + segment[7] - time;
                this.setCircle(
                    segment[0] + (segment[3] - segment[0]) * progress,
                    segment[1] + (segment[4] - segment[1]) * progress,
                    segment[2] + (segment[5] - segment[2]) * progress
                );
            }

            return;
        }

        time -= segment[6] + segment[7];
    }

    segment = this.segments[this.segments.length - 1];

    this.index      = this.segments.length - 1;
    this.shrinking  = false;
    this.phaseLeft  = 0;
    this.nextX      = segment[3];
    this.nextY      = segment[4];
    this.nextRadius = segment[5];
    this.done       = this.vanish;
    this.setCircle(segment[3], segment[4], segment[5]);
};

/**
 * Set current circle
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
Zone.prototype.setCircle = function(x, y, radius)
{
    this.x      = x;
    this.y      = y;
    this.radius = Math.max(0, radius);
};

/**
 * Is the point inside the zone?
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} margin
 *
 * @return {Boolean}
 */
Zone.prototype.contains = function(x, y, margin)
{
    var dx = x - this.x,
        dy = y - this.y;

    return Math.sqrt(dx * dx + dy * dy) + (margin || 0) <= this.radius;
};

/**
 * Serialize
 *
 * @return {Object}
 */
Zone.prototype.serialize = function()
{
    return {
        segments: this.segments.map(function (segment) {
            return segment.map(function (value) { return Math.round(value * 100) / 100; });
        }),
        grace: this.grace,
        vanish: this.vanish,
        elapsed: Math.round(this.elapsed)
    };
};

/**
 * Build a zone from serialized data
 *
 * @param {Object} data
 *
 * @return {Zone}
 */
Zone.unserialize = function(data)
{
    if (data && data.planet) {
        return PlanetZone.unserialize(data);
    }

    return new Zone(data.segments, data.grace, data.vanish, data.elapsed);
};

/**
 * Battle royale phases: [wait, shrink] in ms. The classic plan runs about 190s.
 *
 * @type {Array}
 */
Zone.royalePhases   = [[13000, 20000], [20000, 16000], [18000, 14000], [15000, 12000], [12000, 10000]];
Zone.royaleCollapse = [10000, 30000];

/**
 * Fast storm: first shrink after 10s, about 110s in total
 *
 * @type {Array}
 */
Zone.royaleFastPhases   = [[10000, 12000], [9000, 11000], [8000, 10000], [7000, 9000], [6000, 8000]];
Zone.royaleFastCollapse = [5000, 15000];

/**
 * Battle royale plan: five shrinking, drifting phases, then a final collapse to nothing.
 *
 * @param {Number} size Map size
 * @param {Boolean} fast Fast storm rule
 *
 * @return {Zone}
 */
Zone.createRoyale = function(size, fast)
{
    var phases   = fast ? Zone.royaleFastPhases : Zone.royalePhases,
        last     = fast ? Zone.royaleFastCollapse : Zone.royaleCollapse,
        factor   = 0.62,
        x        = size / 2,
        y        = size / 2,
        radius   = size * 0.72,
        segments = [],
        nextRadius, nextX, nextY, angle, distance, i;

    for (i = 0; i < phases.length; i++) {
        nextRadius = radius * factor;
        angle      = Math.random() * Math.PI * 2;
        distance   = Math.random() * (radius - nextRadius) * 0.8;
        nextX      = Math.min(Math.max(x + Math.cos(angle) * distance, nextRadius * 0.6), size - nextRadius * 0.6);
        nextY      = Math.min(Math.max(y + Math.sin(angle) * distance, nextRadius * 0.6), size - nextRadius * 0.6);

        segments.push([x, y, radius, nextX, nextY, nextRadius, phases[i][0], phases[i][1]]);

        x      = nextX;
        y      = nextY;
        radius = nextRadius;
    }

    segments.push([x, y, radius, x, y, 0, last[0], last[1]]);

    return new Zone(segments, 2000, false);
};

/**
 * Closing walls bonus: the arena closes in for a while, then opens again.
 *
 * @param {Number} size Map size
 *
 * @return {Zone}
 */
Zone.createClosingWalls = function(size)
{
    var center = size / 2,
        from   = size * 0.72,
        to     = size * 0.42;

    return new Zone([
        [center, center, from, center, center, to, 1500, 6000],
        [center, center, to, center, center, to, 5000, 0]
    ], 1500, true);
};
