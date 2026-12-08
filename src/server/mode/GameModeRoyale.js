/**
 * Battle Royale: one life per game, a big map and a shrinking safe zone.
 *
 * Rules (room settings, on by default):
 * - royaleFastStorm: the zone starts closing after 10s, about 110s in total.
 * - royaleLoot: power-ups only drop inside the next zone.
 * - royaleRedeploy: curves that die early come back once, on the zone edge.
 *
 * @param {Game} game
 */
function GameModeRoyale(game)
{
    GameMode.call(this, game);

    this.finished  = false;
    this.clock     = 0;
    this.pending   = [];
    this.redeployed = {};
}

GameModeRoyale.prototype = Object.create(GameMode.prototype);
GameModeRoyale.prototype.constructor = GameModeRoyale;

GameModeRoyale.prototype.name = 'royale';

/**
 * Minimum distance between two spawns
 *
 * @type {Number}
 */
GameModeRoyale.prototype.spawnDistance = 18;

/**
 * Redeploy: deaths before this time come back (ms after the start)
 *
 * @type {Number}
 */
GameModeRoyale.prototype.redeployWindow = 30000;

/**
 * Redeploy: time out before coming back (ms)
 *
 * @type {Number}
 */
GameModeRoyale.prototype.redeployDelay = 4000;

/**
 * Redeploy: time without a trail after coming back (ms)
 *
 * @type {Number}
 */
GameModeRoyale.prototype.redeployGhost = 2000;

/**
 * On new round
 */
GameModeRoyale.prototype.onRoundNew = function()
{
    this.game.setZone(null);
    this.clock      = 0;
    this.pending    = [];
    this.redeployed = {};
};

/**
 * On start: the storm starts
 */
GameModeRoyale.prototype.onStart = function()
{
    this.clock = 0;
    this.game.setZone(this.game.planet ? PlanetZone.createRoyale(this.game.planet, this.isRuleOn('royaleFastStorm')) : Zone.createRoyale(this.game.size, this.isRuleOn('royaleFastStorm')));
};

/**
 * On stop: one round is the whole game
 */
GameModeRoyale.prototype.onStop = function()
{
    this.finished = true;
    this.pending  = [];
    this.game.setZone(null);
};

/**
 * Update
 *
 * @param {Number} step
 */
GameModeRoyale.prototype.update = function(step)
{
    if (!this.game.inRound) { return; }

    var entry, i;

    this.clock += step;

    for (i = this.pending.length - 1; i >= 0; i--) {
        entry = this.pending[i];
        entry.time -= step;

        if (entry.stage === 'wait' && entry.time <= 0) {
            this.redeploy(entry);
        } else if (entry.stage === 'ghost' && (entry.time <= 0 || !entry.avatar.alive)) {
            if (entry.avatar.alive) {
                entry.avatar.printManager.start();
            }

            this.pending.splice(i, 1);
        }
    }
};

/**
 * Early deaths get a second chance
 *
 * @param {Avatar} avatar
 * @param {Number} score
 */
GameModeRoyale.prototype.onDeath = function(avatar, score)
{
    if (!this.isRuleOn('royaleRedeploy') || !this.game.zone || this.redeployed[avatar.id] || !avatar.present) { return; }
    if (this.clock > this.redeployWindow) { return; }

    this.redeployed[avatar.id] = true;
    this.pending.push({avatar: avatar, score: score, stage: 'wait', time: this.redeployDelay});
    this.game.emit('mode', {type: 'redeploy', avatar: avatar.id, delay: this.redeployDelay});
};

/**
 * Bring a curve back on the zone edge, facing the centre
 *
 * @param {Object} entry
 */
GameModeRoyale.prototype.redeploy = function(entry)
{
    var avatar = entry.avatar,
        zone   = this.game.zone,
        margin = avatar.radius + 2,
        planet = this.game.planet,
        z      = 0,
        angle, distance, x, y, point, heading, tries;

    if (!zone || !avatar.present || this.game.getAliveAvatars().count() < 1) {
        this.pending.splice(this.pending.indexOf(entry), 1);
        this.game.checkRoundEnd();
        return;
    }

    for (tries = 0; tries < 30; tries++) {
        if (planet) {
            point = planet.getPointAround([zone.x, zone.y, zone.z], Math.max(0, Math.min(zone.radius * 0.85 - margin, Math.PI * planet.radius * 0.95)));
            x = point[0];
            y = point[1];
            z = point[2];

            if (this.isClear(x, y, avatar.radius * 4, z)) { break; }
            continue;
        }

        angle    = Math.random() * Math.PI * 2;
        distance = Math.max(0, zone.radius * 0.85 - margin);
        x        = Math.min(Math.max(zone.x + Math.cos(angle) * distance, margin), this.game.size - margin);
        y        = Math.min(Math.max(zone.y + Math.sin(angle) * distance, margin), this.game.size - margin);

        if (this.isClear(x, y, avatar.radius * 4)) { break; }
    }

    this.game.deaths.remove(avatar);
    avatar.addScore(-entry.score);
    avatar.alive     = true;
    avatar.graceTime = this.redeployGhost;
    avatar.setPosition(x, y, z);

    if (planet) {
        heading = planet.getRandomHeading(x, y, z);
        planet.turn([x, y, z], heading, planet.getBearing([x, y, z], heading, [zone.x, zone.y, zone.z]));
        avatar.setHeading(heading);
    } else {
        avatar.setAngle(Math.atan2(zone.y - y, zone.x - x));
    }

    avatar.printManager.lastX = x;
    avatar.printManager.lastY = y;
    avatar.printManager.lastZ = z;

    entry.stage = 'ghost';
    entry.time  = this.redeployGhost;

    this.game.emit('mode', {type: 'redeploy', avatar: avatar.id, delay: 0, x: x, y: y, z: z, angle: avatar.angle});
};

/**
 * Is there no trail around this point?
 *
 * @return {Boolean}
 */
GameModeRoyale.prototype.isClear = function(x, y, radius, z)
{
    var body = new Body(x, y, radius, null);

    body.z = z || 0;

    return !this.game.world.getBody(body);
};

/**
 * Hold the round while someone is about to come back
 *
 * @return {Boolean}
 */
GameModeRoyale.prototype.isRoundHeld = function()
{
    if (this.game.getAliveAvatars().count() < 1) { return false; }

    for (var i = this.pending.length - 1; i >= 0; i--) {
        if (this.pending[i].stage === 'wait' && this.pending[i].avatar.present) { return true; }
    }

    return false;
};

/**
 * Spread the spawns out, and drop the loot in the next zone
 */
GameModeRoyale.prototype.isPositionAllowed = function(x, y, margin, z)
{
    var zone = this.game.zone,
        avatar, i;

    if (zone && this.isRuleOn('royaleLoot') && this.game.inRound && this.game.started) {
        return this.getDistance(x, y, zone.nextX, zone.nextY, z, zone.nextZ) + (margin || 0) <= Math.max(zone.nextRadius, 8);
    }

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.present && avatar.spawned && this.game.getDistance(x, y, z, avatar.x, avatar.y, avatar.z) < this.spawnDistance) {
            return false;
        }
    }

    return !zone || zone.contains(x, y, margin, z);
};

/**
 * One round, then the game ends
 *
 * @return {Avatar|Boolean|null}
 */
GameModeRoyale.prototype.isWon = function()
{
    if (!this.finished) { return null; }

    return this.game.roundWinner ? this.game.roundWinner : true;
};

/**
 * Clean up
 */
GameModeRoyale.prototype.destroy = function()
{
    this.pending    = [];
    this.redeployed = {};
    GameMode.prototype.destroy.call(this);
};
