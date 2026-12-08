/**
 * Planet zone: the safe zone on a Planet map, a spherical cap that moves and shrinks
 *
 * Same interface as Zone. Each segment is
 * [x, y, z, radius, nextX, nextY, nextZ, nextRadius, wait, shrink]
 * where the points are on the sphere and radii are distances along the surface.
 *
 * @param {Array} segments
 * @param {Number} grace
 * @param {Boolean} vanish
 * @param {Number} elapsed
 * @param {Number} planetRadius
 */
function PlanetZone(segments, grace, vanish, elapsed, planetRadius)
{
    this.planetRadius = planetRadius;
    this.planet       = new Planet(planetRadius * 2 * Math.sqrt(Math.PI));
    this.segments     = segments;
    this.grace        = typeof(grace) === 'number' ? grace : Zone.prototype.grace;
    this.vanish       = vanish ? true : false;
    this.elapsed      = elapsed || 0;
    this.done         = false;
    this.shrinking    = false;
    this.phaseLeft    = 0;
    this.index        = 0;

    this.setCap(segments[0][0], segments[0][1], segments[0][2], segments[0][3]);
    this.nextX      = this.x;
    this.nextY      = this.y;
    this.nextZ      = this.z;
    this.nextRadius = this.radius;

    this.compute();
}

PlanetZone.prototype.planetZone = true;

/**
 * Update
 *
 * @param {Number} step
 */
PlanetZone.prototype.update = function(step)
{
    this.elapsed += step;
    this.compute();
};

/**
 * Compute the cap for the elapsed time
 */
PlanetZone.prototype.compute = function()
{
    var time = this.elapsed,
        segment, progress, point, i;

    for (i = 0; i < this.segments.length; i++) {
        segment = this.segments[i];

        if (time < segment[8] + segment[9]) {
            this.index      = i;
            this.nextX      = segment[4];
            this.nextY      = segment[5];
            this.nextZ      = segment[6];
            this.nextRadius = segment[7];

            if (time < segment[8]) {
                this.shrinking = false;
                this.phaseLeft = segment[8] - time;
                this.setCap(segment[0], segment[1], segment[2], segment[3]);
            } else {
                progress = segment[9] > 0 ? (time - segment[8]) / segment[9] : 1;
                point    = this.planet.slerp([segment[0], segment[1], segment[2]], [segment[4], segment[5], segment[6]], progress);
                this.shrinking = true;
                this.phaseLeft = segment[8] + segment[9] - time;
                this.setCap(point[0], point[1], point[2], segment[3] + (segment[7] - segment[3]) * progress);
            }

            return;
        }

        time -= segment[8] + segment[9];
    }

    segment = this.segments[this.segments.length - 1];

    this.index      = this.segments.length - 1;
    this.shrinking  = false;
    this.phaseLeft  = 0;
    this.nextX      = segment[4];
    this.nextY      = segment[5];
    this.nextZ      = segment[6];
    this.nextRadius = segment[7];
    this.done       = this.vanish;
    this.setCap(segment[4], segment[5], segment[6], segment[7]);
};

/**
 * Set the current cap
 */
PlanetZone.prototype.setCap = function(x, y, z, radius)
{
    this.x      = x;
    this.y      = y;
    this.z      = z;
    this.radius = Math.max(0, radius);
};

/**
 * Is the point inside the safe cap (with a margin)?
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} margin
 * @param {Number} z
 *
 * @return {Boolean}
 */
PlanetZone.prototype.contains = function(x, y, margin, z)
{
    return this.planet.getDistance(x, y, z || 0, this.x, this.y, this.z) + (margin || 0) <= this.radius;
};

/**
 * Share of the planet that is still safe (0 to 1)
 *
 * @return {Number}
 */
PlanetZone.prototype.getSafeShare = function()
{
    return (1 - Math.cos(Math.min(Math.PI, this.radius / this.planetRadius))) / 2;
};

/**
 * Serialize
 *
 * @return {Object}
 */
PlanetZone.prototype.serialize = function()
{
    return {
        planet: true,
        planetRadius: Math.round(this.planetRadius * 1000) / 1000,
        segments: this.segments.map(function (segment) {
            return segment.map(function (value) { return Math.round(value * 100) / 100; });
        }),
        grace: this.grace,
        vanish: this.vanish,
        elapsed: Math.round(this.elapsed)
    };
};

/**
 * Unserialize
 *
 * @param {Object} data
 *
 * @return {PlanetZone}
 */
PlanetZone.unserialize = function(data)
{
    return new PlanetZone(data.segments, data.grace, data.vanish, data.elapsed, data.planetRadius);
};

/**
 * Battle Royale storm on a planet: starts as the whole planet and shrinks in 5 phases
 *
 * @param {Planet} planet
 * @param {Boolean} fast Fast storm rule
 *
 * @return {PlanetZone}
 */
PlanetZone.createRoyale = function(planet, fast)
{
    // [wait, shrink] per phase: a bit quicker than the flat storm, planet rounds end sooner
    var phases   = fast ? Zone.royaleFastPhases : [[8000, 16000], [16000, 14000], [15000, 12000], [13000, 11000], [11000, 9000]],
        last     = fast ? Zone.royaleFastCollapse : [10000, 30000],
        r        = planet.radius,
        radii    = [Math.PI * r, 1.95 * r, 1.25 * r, 0.8 * r, 0.5 * r, 0.3 * r],
        center   = planet.getRandomPoint(),
        segments = [],
        next, i;

    for (i = 0; i < phases.length; i++) {
        next = planet.getPointAround(center, Math.random() * Math.min(radii[i] - radii[i + 1], r) * 0.6);
        segments.push([center[0], center[1], center[2], radii[i], next[0], next[1], next[2], radii[i + 1], phases[i][0], phases[i][1]]);
        center = next;
    }

    segments.push([center[0], center[1], center[2], radii[radii.length - 1], center[0], center[1], center[2], 0, last[0], last[1]]);

    return new PlanetZone(segments, 2000, false, 0, r);
};

/**
 * Closing Walls on a planet: a cap closes in to about a third of the planet, then vanishes
 *
 * @param {Planet} planet
 * @param {Array} center Optional point to close in on
 *
 * @return {PlanetZone}
 */
PlanetZone.createClosingWalls = function(planet, center)
{
    var r    = planet.radius,
        c    = center || planet.getRandomPoint(),
        from = 2.6 * r,
        to   = 1.25 * r;

    return new PlanetZone([
        [c[0], c[1], c[2], from, c[0], c[1], c[2], to, 1500, 6000],
        [c[0], c[1], c[2], to, c[0], c[1], c[2], to, 5000, 0]
    ], 1500, true, 0, r);
};
