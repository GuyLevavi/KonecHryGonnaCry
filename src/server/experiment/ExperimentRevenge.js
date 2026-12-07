/**
 * Revenge riders: a dead curve becomes a rider that slides along the arena edge with its turn keys.
 * Pressing both keys together drops a short wall pointing inward (one wall per rider, with a cooldown).
 * A curve that dies on a rider's wall gives the rider a point.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentRevenge(manager)
{
    Experiment.call(this, manager);

    this.riders = {};
    this.wallId = 0;
}

ExperimentRevenge.prototype = Object.create(Experiment.prototype);
ExperimentRevenge.prototype.constructor = ExperimentRevenge;

ExperimentRevenge.prototype.name = 'revenge';

/**
 * Rider speed along the edge (map units per ms)
 *
 * @type {Number}
 */
ExperimentRevenge.prototype.speed = 0.04;

/**
 * Time between two walls (ms)
 *
 * @type {Number}
 */
ExperimentRevenge.prototype.cooldown = 7000;

/**
 * Time before a new rider can drop its first wall (ms)
 *
 * @type {Number}
 */
ExperimentRevenge.prototype.firstCooldown = 2500;

/**
 * Wall length, as a fraction of the map size (clamped)
 *
 * @type {Number}
 */
ExperimentRevenge.prototype.lengthFactor = 0.13;

/**
 * Time the wall takes to grow to full length (ms): a short warning for whoever is nearby
 *
 * @type {Number}
 */
ExperimentRevenge.prototype.growTime = 600;

/**
 * Points for a revenge kill
 *
 * @type {Number}
 */
ExperimentRevenge.prototype.points = 1;

/**
 * New round: no riders
 */
ExperimentRevenge.prototype.onRoundNew = function()
{
    this.riders = {};
};

/**
 * Round stop: riders leave
 */
ExperimentRevenge.prototype.onStop = function()
{
    this.riders = {};
};

/**
 * Perimeter length
 *
 * @return {Number}
 */
ExperimentRevenge.prototype.getPerimeter = function()
{
    return this.game.world.size * 4;
};

/**
 * Point on the edge for a perimeter position (clockwise from the top left corner)
 *
 * @param {Number} p
 *
 * @return {Array} [x, y, inward angle]
 */
ExperimentRevenge.prototype.getEdgePoint = function(p)
{
    var size = this.game.world.size;

    p = ((p % (4 * size)) + 4 * size) % (4 * size);

    if (p < size) { return [p, 0, Math.PI / 2]; }
    if (p < 2 * size) { return [size, p - size, Math.PI]; }
    if (p < 3 * size) { return [3 * size - p, size, -Math.PI / 2]; }

    return [0, 4 * size - p, 0];
};

/**
 * Perimeter position closest to a point
 *
 * @param {Number} x
 * @param {Number} y
 *
 * @return {Number}
 */
ExperimentRevenge.prototype.getClosestEdge = function(x, y)
{
    var size  = this.game.world.size,
        dists = [y, size - x, size - y, x],
        side  = dists.indexOf(Math.min.apply(Math, dists));

    switch (side) {
        case 0: return x;
        case 1: return size + y;
        case 2: return 3 * size - x;
        default: return 4 * size - y;
    }
};

/**
 * A curve died: it becomes a rider (only when someone is still alive to haunt)
 *
 * @param {Avatar} victim
 * @param {Avatar|null} killer
 * @param {String|null} reason
 */
ExperimentRevenge.prototype.onKill = function(victim, killer, reason)
{
    if (reason === 'revenge' && killer && killer !== victim && killer.player) {
        killer.addScore(this.points);
        this.emit({type: 'credit', avatar: killer.id, victim: victim.id, points: this.points});
    }

    if (!this.game.inRound || this.riders[victim.id] || !victim.player || this.game.avatars.count() < 2) { return; }

    var rider = {
        avatar: victim,
        p: this.getClosestEdge(victim.x, victim.y),
        move: 0,
        cooldown: this.firstCooldown,
        wall: null,
        syncTimer: 0
    };

    this.riders[victim.id] = rider;
    this.emitRider(rider);
};

/**
 * Steering from a dead player moves its rider
 *
 * @param {Avatar} avatar
 * @param {Number} move
 */
ExperimentRevenge.prototype.onMove = function(avatar, move)
{
    var rider = this.riders[avatar.id];

    if (rider) {
        rider.move = move ? (move > 0 ? 1 : -1) : 0;
        this.emitRider(rider);
    }
};

/**
 * Drop a wall (both keys together)
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
ExperimentRevenge.prototype.drop = function(avatar)
{
    var rider = this.riders[avatar.id],
        size  = this.game.world.size,
        edge, length, wall;

    if (!rider || rider.cooldown > 0) { return false; }

    edge   = this.getEdgePoint(rider.p);
    length = Math.max(10, Math.min(30, size * this.lengthFactor));

    // Keep it off the corners
    edge[0] = Math.min(size - 4, Math.max(4, edge[0]));
    edge[1] = Math.min(size - 4, Math.max(4, edge[1]));

    this.clearWall(rider);

    wall = {
        id: ++this.wallId,
        x: edge[0],
        y: edge[1],
        angle: edge[2],
        length: length,
        grown: 0,
        time: 0,
        radius: avatar.radius,
        bodies: []
    };

    rider.wall     = wall;
    rider.cooldown = this.cooldown;

    this.emit({
        type: 'wall',
        id: wall.id,
        avatar: avatar.id,
        from: [this.round(wall.x), this.round(wall.y)],
        to: [this.round(wall.x + Math.cos(wall.angle) * length), this.round(wall.y + Math.sin(wall.angle) * length)],
        width: wall.radius,
        grow: this.growTime
    });
    this.emitRider(rider);

    return true;
};

/**
 * Remove a rider's wall
 *
 * @param {Object} rider
 */
ExperimentRevenge.prototype.clearWall = function(rider)
{
    var wall = rider.wall;

    if (!wall) { return; }

    for (var i = 0; i < wall.bodies.length; i++) {
        this.game.world.removeBody(wall.bodies[i]);
    }

    rider.wall = null;
    this.emit({type: 'wall:clear', id: wall.id});
};

/**
 * Update riders and grow walls
 *
 * @param {Number} step
 */
ExperimentRevenge.prototype.update = function(step)
{
    var rider, id;

    for (id in this.riders) {
        if (!this.riders.hasOwnProperty(id)) { continue; }

        rider = this.riders[id];

        if (!rider.avatar.player) {
            this.clearWall(rider);
            delete this.riders[id];
            continue;
        }

        // Back in the game (Battle Royale redeploy): no longer a rider, its wall stays
        if (rider.avatar.alive && this.game.inRound) {
            delete this.riders[id];
            this.emit({type: 'rider:gone', avatar: rider.avatar.id});
            continue;
        }

        if (rider.cooldown > 0) {
            rider.cooldown -= step;
        }

        if (rider.move) {
            rider.p = (rider.p + rider.move * this.speed * step + this.getPerimeter()) % this.getPerimeter();
            rider.syncTimer += step;

            if (rider.syncTimer > 500) {
                this.emitRider(rider);
            }
        }

        if (rider.wall && rider.wall.grown < rider.wall.length) {
            this.growWall(rider, step);
        }
    }
};

/**
 * Grow a wall, adding lethal points as it goes
 *
 * @param {Object} rider
 * @param {Number} step
 */
ExperimentRevenge.prototype.growWall = function(rider, step)
{
    var wall   = rider.wall,
        target = Math.min(wall.length, wall.length * (wall.time + step) / this.growTime),
        spacing = wall.radius,
        body, d;

    wall.time += step;

    for (d = wall.grown + spacing; d <= target; d += spacing) {
        body = new RevengeBody(wall.x + Math.cos(wall.angle) * d, wall.y + Math.sin(wall.angle) * d, wall.radius, rider.avatar);
        this.game.world.addBody(body);
        wall.bodies.push(body);
        wall.grown = d;
    }

    if (target >= wall.length) {
        wall.grown = wall.length;
    }
};

/**
 * Tell clients where a rider is and where it's going
 *
 * @param {Object} rider
 */
ExperimentRevenge.prototype.emitRider = function(rider)
{
    rider.syncTimer = 0;
    this.emit(this.getRiderEvent(rider));
};

/**
 * Rider event
 *
 * @param {Object} rider
 *
 * @return {Object}
 */
ExperimentRevenge.prototype.getRiderEvent = function(rider)
{
    var edge = this.getEdgePoint(rider.p);

    return {
        type: 'rider',
        avatar: rider.avatar.id,
        p: this.round(rider.p),
        x: this.round(edge[0]),
        y: this.round(edge[1]),
        move: rider.move,
        speed: this.speed,
        size: this.game.world.size,
        ready: Math.max(0, Math.round(rider.cooldown))
    };
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentRevenge.prototype.getState = function()
{
    var events = [], rider, id;

    for (id in this.riders) {
        if (this.riders.hasOwnProperty(id)) {
            rider = this.riders[id];
            events.push(this.getRiderEvent(rider));

            if (rider.wall) {
                events.push({
                    type: 'wall',
                    id: rider.wall.id,
                    avatar: rider.avatar.id,
                    from: [this.round(rider.wall.x), this.round(rider.wall.y)],
                    to: [this.round(rider.wall.x + Math.cos(rider.wall.angle) * rider.wall.length), this.round(rider.wall.y + Math.sin(rider.wall.angle) * rider.wall.length)],
                    width: rider.wall.radius,
                    grow: 0
                });
            }
        }
    }

    return events;
};

/**
 * A point of a revenge wall: kills, and credits the rider
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 * @param {Avatar} owner
 */
function RevengeBody(x, y, radius, owner)
{
    Body.call(this, x, y, radius, owner);
}

RevengeBody.prototype = Object.create(Body.prototype);
RevengeBody.prototype.constructor = RevengeBody;

RevengeBody.prototype.killReason = 'revenge';

/**
 * Old trail? (for the kill log)
 *
 * @return {Boolean}
 */
RevengeBody.prototype.isOld = function()
{
    return true;
};
