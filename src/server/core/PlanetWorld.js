/**
 * Planet world: collision space for the Planet map
 *
 * Same interface as World, but bodies live on a sphere centred on the origin
 * and are stored in a 3D grid of cubic cells. There are no borders.
 *
 * @param {Planet} planet
 */
function PlanetWorld(planet)
{
    this.planet     = planet;
    this.size       = planet.size;
    this.islands    = new Collection();
    this.islandSize = this.cellSize;
    this.active     = false;
    this.bodyCount  = 0;
    this.cells      = {};
}

PlanetWorld.prototype = Object.create(World.prototype);
PlanetWorld.prototype.constructor = PlanetWorld;

/**
 * Cell edge length
 *
 * @type {Number}
 */
PlanetWorld.prototype.cellSize = 4;

/**
 * Get (or create) the cell at grid coordinates
 *
 * @param {Number} i
 * @param {Number} j
 * @param {Number} k
 * @param {Boolean} create
 *
 * @return {Island|null}
 */
PlanetWorld.prototype.getCell = function(i, j, k, create)
{
    var id   = i + ':' + j + ':' + k,
        cell = this.cells[id];

    if (!cell && create) {
        cell = new PlanetIsland(id);
        this.cells[id] = cell;
        this.islands.add(cell);
    }

    return cell || null;
};

/**
 * Call back with every cell the body's bounding cube touches
 *
 * @param {Body} body
 * @param {Number} radius
 * @param {Boolean} create
 * @param {Function} callback Return true to stop
 *
 * @return {*} The value that stopped the walk
 */
PlanetWorld.prototype.walkCells = function(x, y, z, radius, create, callback)
{
    var c  = this.cellSize,
        x0 = Math.floor((x - radius) / c), x1 = Math.floor((x + radius) / c),
        y0 = Math.floor((y - radius) / c), y1 = Math.floor((y + radius) / c),
        z0 = Math.floor((z - radius) / c), z1 = Math.floor((z + radius) / c),
        cell, result, i, j, k;

    for (i = x0; i <= x1; i++) {
        for (j = y0; j <= y1; j++) {
            for (k = z0; k <= z1; k++) {
                cell = this.getCell(i, j, k, create);

                if (cell) {
                    result = callback(cell);

                    if (result) { return result; }
                }
            }
        }
    }

    return null;
};

/**
 * Add a body
 *
 * @param {Body} body
 */
PlanetWorld.prototype.addBody = function(body)
{
    if (!this.active) { return; }

    body.id = this.bodyCount++;

    this.walkCells(body.x, body.y, body.z || 0, body.radius, true, function (cell) {
        cell.addBody(body);
    });
};

/**
 * Get one body colliding with the given body
 *
 * @param {Body} body
 *
 * @return {Body|null}
 */
PlanetWorld.prototype.getBody = function(body)
{
    return this.walkCells(body.x, body.y, body.z || 0, body.radius, false, function (cell) {
        return cell.getBody(body);
    });
};

/**
 * Is this position free?
 *
 * @param {Body} body
 *
 * @return {Boolean}
 */
PlanetWorld.prototype.testBody = function(body)
{
    return this.getBody(body) === null;
};

/**
 * A free random position on the planet
 *
 * @param {Number} radius
 * @param {Number} border
 *
 * @return {Array} [x, y, z]
 */
PlanetWorld.prototype.getRandomPosition = function(radius, border)
{
    var margin = radius + (border || 0) * this.size,
        body   = new Body(0, 0, margin),
        point;

    for (var tries = 0; tries < 300; tries++) {
        point  = this.planet.getRandomPoint();
        body.x = point[0];
        body.y = point[1];
        body.z = point[2];

        if (this.testBody(body)) { break; }
    }

    return point;
};

/**
 * Random direction: on a planet any direction is fine (no walls)
 *
 * @return {Float}
 */
PlanetWorld.prototype.getRandomDirection = function()
{
    return this.getRandomAngle();
};

/**
 * No borders on a planet
 *
 * @return {null}
 */
PlanetWorld.prototype.getBoundIntersect = function()
{
    return null;
};

/**
 * Remove every body inside a ball
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 * @param {Number} z
 *
 * @return {Number} Number of bodies removed
 */
PlanetWorld.prototype.removeBodiesInCircle = function(x, y, radius, z)
{
    if (!this.active) { return 0; }

    var doomed = [],
        seen   = {},
        world  = this,
        i;

    z = z || 0;

    this.walkCells(x, y, z, radius, false, function (cell) {
        for (var k = cell.bodies.items.length - 1; k >= 0; k--) {
            var body = cell.bodies.items[k],
                dx = body.x - x, dy = body.y - y, dz = (body.z || 0) - z;

            if (!seen[body.id] && Math.sqrt(dx * dx + dy * dy + dz * dz) < radius + body.radius) {
                seen[body.id] = true;
                doomed.push(body);
            }
        }
    });

    for (i = doomed.length - 1; i >= 0; i--) {
        world.removeBody(doomed[i]);
    }

    return doomed.length;
};

/**
 * Planet island: a cubic cell of the 3D grid
 *
 * @param {String} id
 */
function PlanetIsland(id)
{
    this.id     = id;
    this.bodies = new Collection([], 'id');
}

PlanetIsland.prototype = Object.create(Island.prototype);
PlanetIsland.prototype.constructor = PlanetIsland;

/**
 * Get a body touching the given one
 *
 * @param {Body} body
 *
 * @return {Body|null}
 */
PlanetIsland.prototype.getBody = function(body)
{
    for (var i = this.bodies.items.length - 1; i >= 0; i--) {
        if (this.bodiesTouch(this.bodies.items[i], body)) {
            return this.bodies.items[i];
        }
    }

    return null;
};

/**
 * Do two bodies touch (in 3D)?
 *
 * @param {Body} bodyA
 * @param {Body} bodyB
 *
 * @return {Boolean}
 */
PlanetIsland.prototype.bodiesTouch = function(bodyA, bodyB)
{
    var dx = bodyA.x - bodyB.x,
        dy = bodyA.y - bodyB.y,
        dz = (bodyA.z || 0) - (bodyB.z || 0),
        radius = bodyA.radius + bodyB.radius;

    return dx * dx + dy * dy + dz * dz < radius * radius && bodyA.match(bodyB);
};
