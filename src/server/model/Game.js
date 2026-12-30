/**
 * Game
 *
 * @param {Room} room
 */
function Game(room)
{
    BaseGame.call(this, room);

    this.world        = new World(this.size);
    this.deaths       = new Collection([], 'id');
    this.controller   = new GameController(this);
    this.bonusStack   = new GameBonusStack(this);
    this.roundWinner  = null;
    this.gameWinner   = null;
    this.places       = null;
    this.deathInFrame = false;
    this.zone         = null;
    this.mode         = GameMode.create(this, room.config.getMode());
    this.experiments  = new ExperimentManager(this, room.config.getActiveExperiments());
    this.match        = room.ranking ? new MatchRecord(this, room.ranking) : null;

    this.onPoint = this.onPoint.bind(this);

    var avatar, i;

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        avatar.clear();
        avatar.printManager.holeFactor = room.config.getHoleSizeFactor();
        avatar.on('point', this.onPoint);
    }
}

Game.prototype = Object.create(BaseGame.prototype);
Game.prototype.constructor = Game;

/**
 * Update
 *
 * @param {Number} step
 */
Game.prototype.update = function(step)
{
    var score = this.deaths.count(),
        avatar, border, borderless, inHole, i, position, killer;

    this.deathInFrame = false;

    // The Flash game freezes the moment a round is over: nobody moves on
    if (!this.inRound) {
        return;
    }

    // Everyone else left a ranked match for good: no need to crash to win it
    if (this.isRanked() && this.getPresentAvatars().count() + this.countHeld() <= 1) {
        return this.endRound();
    }

    // Everyone is away or came back too late for this round: on to the next one
    if (this.isRanked() && this.getAliveAvatars().isEmpty()) {
        return this.endRound();
    }

    // Like the Flash game: curves move in player order, and each is tested right away
    for (i = 0; i < this.avatars.items.length; i++) {
        avatar = this.avatars.items[i];

        if (avatar.alive) {
            avatar.update(step);

            if (avatar.graceTime > 0) {
                avatar.graceTime -= step;
            }

            // In a hole (a gap in the line, or Ghost) the Flash game tests nothing at all:
            // the curve flies over lines and past closed walls, and is tested again when the line resumes
            inHole     = !avatar.printing;
            borderless = this.borderless || avatar.borderless;
            border     = borderless ? this.world.getBoundIntersect(avatar.body, 0) : this.isOutside(avatar.body);

            if (border && borderless) {
                // Count the way up to the wall, then go on from the opposite wall:
                // the jump across the field is not distance, so it starts no hole
                avatar.printManager.test();
                position = this.world.getOposite(border[0], border[1]);
                avatar.setPosition(position[0], position[1]);
                avatar.printManager.moveTo(avatar.x, avatar.y);
            } else if (border && !inHole) {
                this.kill(avatar, null, score);
            } else if (!border && !inHole && !avatar.invincible && !(avatar.graceTime > 0)) {
                killer = this.world.getBody(avatar.body);

                if (killer) {
                    this.kill(avatar, killer, score, killer.killReason);
                }
            }

            if (avatar.alive) {
                avatar.printManager.test();
            }

            // The Flash game checks power-ups after the crash test: a curve that dies on one still takes it
            this.bonusManager.testCatch(avatar);
        }
    }

    this.mode.update(step, score);
    this.experiments.update(step);

    if (this.zone) {
        this.updateZone(step, score);
    }

    if (this.deathInFrame) {
        this.checkRoundEnd();
    }
};

/**
 * Move the zone and hurt the curves outside of it
 *
 * @param {Number} step
 * @param {Number} score
 */
Game.prototype.updateZone = function(step, score)
{
    var avatar, i;

    this.zone.update(step);

    if (this.zone.done) {
        this.setZone(null);
        return;
    }

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];

        if (!avatar.alive) { continue; }

        if (this.zone.contains(avatar.x, avatar.y)) {
            avatar.stormTime = 0;
        } else {
            avatar.stormTime += step;

            if (avatar.stormTime >= this.zone.grace) {
                this.kill(avatar, null, score, 'storm');
            }
        }
    }
};

/**
 * Set the zone (or remove it with null)
 *
 * @param {Zone|null} zone
 */
Game.prototype.setZone = function(zone)
{
    if (!zone && !this.zone) { return; }

    this.zone = zone;

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].stormTime = 0;
    }

    this.emit('zone', zone ? zone.serialize() : null);
};

/**
 * Blow up every trail around a point
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
Game.prototype.blast = function(x, y, radius)
{
    this.world.removeBodiesInCircle(x, y, radius);
    this.emit('blast', [x, y, radius]);
};

/**
 * Is this position fine for a spawn or a bonus?
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} margin
 *
 * @return {Boolean}
 */
Game.prototype.isPositionAllowed = function(x, y, margin)
{
    if (this.zone && !this.zone.contains(x, y, margin)) {
        return false;
    }

    return this.mode.isPositionAllowed(x, y, margin);
};

/**
 * Kill an avatar
 *
 * @param {Avatar} avatar
 * @param {Body|null} killer
 * @param {Number} score
 */
Game.prototype.kill = function(avatar, killer, score, reason) {
    var credit = this.mode.creditKill(avatar, killer, reason || null);

    if (credit) {
        killer = credit.killer;
        reason = credit.reason;
    }

    avatar.die(killer, reason);
    this.deaths.add(avatar);
    this.deathInFrame = true;
    this.rewardSurvivors();

    if (this.match) {
        this.match.onDeath(avatar, killer && killer.data instanceof Avatar ? killer.data : null, reason || null);
    }

    if (this.experiments) {
        this.experiments.onKill(avatar, killer && killer.data instanceof Avatar ? killer.data : null, reason || (killer ? killer.killReason : null) || null);
    }
    this.mode.onDeath(avatar, 0, reason || null);
};

/**
 * Achtung scoring: every death gives +1 right away to every curve still alive.
 * Over a round this adds up to the same totals as before (the k-th curve to die has k points,
 * the winner has one per opponent), but everyone sees their points the moment they earn them.
 */
Game.prototype.rewardSurvivors = function()
{
    for (var avatar, i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];

        if (avatar.alive && avatar.present) {
            avatar.addScore(1);
        }
    }
};

/**
 * Is this a ranked match?
 *
 * @return {Boolean}
 */
Game.prototype.isRanked = function()
{
    return this.match && this.match.ranked ? true : false;
};

/**
 * Remove a avatar from the game
 *
 * @param {Avatar} avatar
 */
Game.prototype.removeAvatar = function(avatar)
{
    if (!this.avatars || !this.avatars.exists(avatar)) { return; }

    // The countdown counts too: leaving in it again and again would stall the match
    var escaped = this.isRanked() && this.inRound && avatar.alive;

    BaseGame.prototype.removeAvatar.call(this, avatar);

    if (this.match) {
        this.match.onLeave(avatar);
    }

    // Ranked: pulling the plug before a crash is a crash, the others get their point
    if (escaped) {
        this.rewardSurvivors();
    }

    this.emit('player:leave', {player: avatar.player});
    this.checkRoundEnd();
};

/**
 * Add a curve for a player who joins the game in progress: it plays from the next round
 *
 * @param {Avatar} avatar
 */
Game.prototype.addAvatar = function(avatar)
{
    if (!this.avatars || this.avatars.exists(avatar)) { return false; }

    avatar.clear();
    avatar.printManager.holeFactor = this.room.config.getHoleSizeFactor();
    avatar.on('point', this.onPoint);
    avatar.ready   = true;
    avatar.alive   = false;
    avatar.present = true;
    avatar.spawned = false;

    this.avatars.add(avatar);

    if (this.match) {
        this.match.add(avatar);
    }

    this.emit('player:join', {player: avatar.player});

    return true;
};

/**
 * A player who left comes back: their curve plays again from the next round
 *
 * @param {Avatar} avatar
 */
Game.prototype.returnAvatar = function(avatar)
{
    if (!avatar || !this.avatars || !this.avatars.exists(avatar) || avatar.present) { return false; }

    avatar.present = true;
    avatar.ready   = true;
    avatar.alive   = false;
    this.emit('player:return', {player: avatar.player});

    return true;
};

/**
 * How many players the room is waiting for (left during the game, may come back)
 *
 * @return {Number}
 */
Game.prototype.countHeld = function()
{
    return this.room.controller && this.room.controller.held ? this.room.controller.held.count() : 0;
};

/**
 * Start the round loop (not once the game is over)
 */
Game.prototype.start = function()
{
    if (!this.ended) {
        BaseGame.prototype.start.call(this);
    }
};

/**
 * New round (not once the game is over)
 *
 * @param {Number} time
 */
Game.prototype.newRound = function(time)
{
    if (!this.ended) {
        BaseGame.prototype.newRound.call(this, time);
    }
};

/**
 * Is any of the head's collision rectangle outside the field? Like the Flash game: head-on, a curve
 * dies when its centre reaches the wall; along a wall, when its line's edge does.
 *
 * @param {AvatarBody} body
 *
 * @return {Boolean}
 */
Game.prototype.isOutside = function(body)
{
    var box = body.getBox(), size = this.world.size, i, j, x, y;

    for (i = -1; i <= 1; i += 2) {
        for (j = -1; j <= 1; j += 2) {
            x = box.x + i * box.hl * box.ux - j * box.hw * box.uy;
            y = box.y + i * box.hl * box.uy + j * box.hw * box.ux;

            if (x < 0 || y < 0 || x > size || y > size) {
                return true;
            }
        }
    }

    return false;
};

/**
 * On avatar add point
 *
 * @param {Object} data
 */
Game.prototype.onPoint = function(data)
{
    if (this.started && this.world.active) {
        this.world.addBody(this.getTrailBody(data.avatar, data.x, data.y));
    }

    // A hole (or death) ends the line: the next point starts a new one, with a flat edge
    if (!data.avatar.printing) {
        data.avatar.lastBodyX = null;
    }
};

/**
 * The body for a new trail point: the piece of line from the avatar's previous point
 *
 * @param {Avatar} avatar
 * @param {Number} x
 * @param {Number} y
 *
 * @return {AvatarBody}
 */
Game.prototype.getTrailBody = function(avatar, x, y)
{
    var fromX = avatar.lastBodyX,
        fromY = avatar.lastBodyY,
        // No piece across a jump (through an open wall, a respawn)
        joined = typeof(fromX) === 'number' &&
            Math.sqrt((x - fromX) * (x - fromX) + (y - fromY) * (y - fromY)) < avatar.radius * 4;

    avatar.lastBodyX = x;
    avatar.lastBodyY = y;

    return joined ?
        new AvatarBody(x, y, avatar, fromX, fromY, avatar.angle) :
        new AvatarBody(x, y, avatar, undefined, undefined, avatar.angle);
};

/**
 * Is done
 *
 * @return {Boolean}
 */
Game.prototype.isWon = function()
{
    var present = this.getPresentAvatars().count(),
        forced  = this.mode.isWon(),
        // Players who lost the connection still count while the room waits for them to come back
        waiting = present + this.countHeld();

    if (forced !== null) { return forced; }

    // Ranked: the match waits for whoever may still come back
    if (present <= 0 && !(this.isRanked() && waiting > 1)) { return true; }
    if (this.avatars.count() > 1 && waiting <= 1) { return true; }

    var players = this.sortAvatars(this.getPresentAvatars()),
        leader  = players.items[0],
        second  = players.items[1];

    if (!leader || leader.score < this.maxScore) {
        return null;
    }

    // Achtung: you have to win by 2. While someone is within a point, the goal moves up.
    if (second && second.score > leader.score - this.winLead) {
        this.setMaxScore(leader.score + 1);
        return null;
    }

    return leader;
};

/**
 * Lead needed to win once the goal is reached
 *
 * @type {Number}
 */
Game.prototype.winLead = 2;

/**
 * Move the goal (Achtung's "win by 2")
 *
 * @param {Number} maxScore
 */
Game.prototype.setMaxScore = function(maxScore)
{
    if (this.maxScore !== maxScore) {
        this.maxScore = maxScore;
        this.emit('max-score', maxScore);
    }
};

/**
 * Check if the round should end
 */
Game.prototype.checkRoundEnd = function()
{
    if (!this.inRound) {
        return;
    }

    var alive = false;

    if (this.mode.isRoundHeld()) {
        return;
    }

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        if (this.avatars.items[i].alive) {
            if (!alive) {
                alive = true;
            } else {
                return;
            }
        }
    }

    this.endRound();
};

/**
 * Resolve scores
 */
Game.prototype.resolveScores = function()
{
    var winner;

    if (this.avatars.count() === 1) {
        winner = this.avatars.getFirst();
    } else {
        winner = this.avatars.match(function () { return this.alive; });
    }

    if (winner) {
        // Survivors already got +1 per death; a solo game still scores its round
        if (this.avatars.count() === 1) {
            winner.addScore(1);
        }
        this.roundWinner = winner;
    }

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].resolveScore();
    }
};

/**
 * Clear trails
 */
Game.prototype.clearTrails = function()
{
    this.world.clear();
    this.world.activate();
    this.emit('clear', {game: this});
};

/**
 * Update size
 */
Game.prototype.setSize = function()
{
    BaseGame.prototype.setSize.call(this);

    this.world.clear();
    this.world = new World(this.size);

    this.bonusManager.setSize();
};

/**
 * Check end of round
 */
Game.prototype.onRoundEnd = function()
{
    this.resolveScores();
    this.emit('round:end', {winner: this.roundWinner});

    // Ranked: won is won, whoever closes the tab before the results
    if (this.isRanked() && this.isWon() instanceof Avatar) {
        this.match.decide();
    }
};

/**
 * New round
 */
Game.prototype.onRoundNew = function()
{
    this.emit('round:new', {game: this});
    BaseGame.prototype.onRoundNew.call(this);

    var avatar, position, i;

    this.roundWinner = null;
    this.world.clear();
    this.deaths.clear();
    this.bonusStack.clear();
    this.setZone(null);
    this.mode.onRoundNew();
    this.experiments.onRoundNew();

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].spawned = false;
    }

    var spawns = [], spawn;

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        avatar.leadIn = null;
        if (avatar.present) {
            spawn = this.getFairSpawn(avatar.radius, spawns);
            spawns.push(spawn);
            avatar.setPosition(spawn[0], spawn[1]);
            avatar.setAngle(spawn[2]);
            avatar.spawned = true;
            this.drawLeadIn(avatar);
        } else {
            this.deaths.add(avatar);
        }
    }
};

/**
 * Spawns stay apart: at least this far from each other (Flash px: about four turning circles)
 *
 * @type {Number}
 */
Game.prototype.spawnSpacing = Achtung.toUnits(150);

/**
 * How far ahead (ms) two fresh curves going straight must not meet or cross
 *
 * @type {Number}
 */
Game.prototype.spawnLookAhead = 2000;

/**
 * Closest two fresh curves going straight may come in that time (Flash px)
 *
 * @type {Number}
 */
Game.prototype.spawnClearance = Achtung.toUnits(40);

/**
 * A random spawn that is fair to the ones already placed: far enough from them, and not
 * heading into them or across their path in the first seconds. Random like the Flash game
 * otherwise; if nothing fair turns up (a crowded small map), the best try wins.
 *
 * @param {Number} radius
 * @param {Array} spawns [x, y, angle] already placed
 *
 * @return {Array} [x, y, angle]
 */
Game.prototype.getFairSpawn = function(radius, spawns)
{
    var best = null, bestScore = -Infinity, position, angle, score, tries;

    for (tries = 0; tries < 300; tries++) {
        position = this.getSpawnPosition(radius);
        angle    = this.getSpawnDirection(position[0], position[1]);
        score    = this.getSpawnFairness(position[0], position[1], angle, spawns);

        if (score >= 0) {
            return [position[0], position[1], angle];
        }

        if (score > bestScore) {
            bestScore = score;
            best      = [position[0], position[1], angle];
        }
    }

    return best;
};

/**
 * Spawn fairness: 0 or more is fair, the more negative the worse
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} angle
 * @param {Array} spawns
 *
 * @return {Number}
 */
Game.prototype.getSpawnFairness = function(x, y, angle, spawns)
{
    var reach = Avatar.prototype.velocity * this.spawnLookAhead / 1000,
        score = 0,
        other, distance, closest, i;

    for (i = 0; i < spawns.length; i++) {
        other    = spawns[i];
        distance = Math.hypot(x - other[0], y - other[1]);

        if (distance < this.spawnSpacing) {
            score -= 2 + (this.spawnSpacing - distance);
            continue;
        }

        closest = this.getClosestApproach(x, y, angle, other[0], other[1], other[2], reach);

        if (closest < this.spawnClearance) {
            score -= 1 + (this.spawnClearance - closest);
        } else if (
            this.pathsCross(x, y, angle, other[0], other[1], other[2], reach) ||
            this.pathHitsLeadIn(x, y, angle, other, reach) ||
            this.pathHitsLeadIn(other[0], other[1], other[2], [x, y, angle], reach)
        ) {
            score -= 1;
        }
    }

    return score;
};

/**
 * Closest two curves get when both go straight at the same speed for `reach`
 *
 * @return {Number}
 */
Game.prototype.getClosestApproach = function(x1, y1, a1, x2, y2, a2, reach)
{
    var dx = x2 - x1, dy = y2 - y1,
        vx = Math.cos(a2) - Math.cos(a1), vy = Math.sin(a2) - Math.sin(a1),
        vv = vx * vx + vy * vy,
        t  = vv > 0 ? Math.max(0, Math.min(reach, -(dx * vx + dy * vy) / vv)) : 0;

    return Math.hypot(dx + vx * t, dy + vy * t);
};

/**
 * Do two straight paths of length `reach` cross?
 *
 * @return {Boolean}
 */
Game.prototype.pathsCross = function(x1, y1, a1, x2, y2, a2, reach)
{
    var ex = Math.cos(a1) * reach, ey = Math.sin(a1) * reach,
        fx = Math.cos(a2) * reach, fy = Math.sin(a2) * reach,
        denominator = ex * fy - ey * fx,
        t, u;

    if (Math.abs(denominator) < 1e-9) { return false; }

    t = ((x2 - x1) * fy - (y2 - y1) * fx) / denominator;
    u = ((x2 - x1) * ey - (y2 - y1) * ex) / denominator;

    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
};

/**
 * Does a straight path of length `reach` run into another curve's lead-in line?
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} angle
 * @param {Array} other [x, y, angle]
 * @param {Number} reach
 *
 * @return {Boolean}
 */
Game.prototype.pathHitsLeadIn = function(x, y, angle, other, reach)
{
    // A little longer than the line itself, for its width
    var lead = Achtung.toUnits(Achtung.leadIn + Achtung.lineWidth * 2);

    return this.segmentsCross(
        x, y, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach,
        other[0], other[1], other[0] - Math.cos(other[2]) * lead, other[1] - Math.sin(other[2]) * lead
    );
};

/**
 * Do the segments A-B and C-D cross?
 *
 * @return {Boolean}
 */
Game.prototype.segmentsCross = function(ax, ay, bx, by, cx, cy, dx, dy)
{
    var ex = bx - ax, ey = by - ay,
        fx = dx - cx, fy = dy - cy,
        denominator = ex * fy - ey * fx,
        t, u;

    if (Math.abs(denominator) < 1e-9) { return false; }

    t = ((cx - ax) * fy - (cy - ay) * fx) / denominator;
    u = ((cx - ax) * ey - (cy - ay) * ex) / denominator;

    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
};

/**
 * Longest move (units) when the lead-in is sent to the screens
 *
 * @type {Number}
 */
Game.prototype.leadInStep = 0.5;

/**
 * Achtung's lead-in: before the round starts each curve shows a short line in its colour
 * behind its head, so everyone sees who is who and where they are heading
 *
 * @param {Avatar} avatar
 */
Game.prototype.drawLeadIn = function(avatar)
{
    var length = Achtung.toUnits(Achtung.leadIn),
        x0 = avatar.x - Math.cos(avatar.angle) * length,
        y0 = avatar.y - Math.sin(avatar.angle) * length,
        x1 = avatar.x,
        y1 = avatar.y;

    var steps = Math.ceil(length / this.leadInStep), i;

    // Sent to the screens as a run of short moves while drawing: a screen starts a new line
    // after any jump longer than a unit, so one long move would show nothing at all
    avatar.setPrinting(true);
    avatar.setPosition(x0, y0);
    avatar.addPoint(x0, y0);

    for (i = 1; i <= steps; i++) {
        avatar.setPosition(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps);
    }

    avatar.addPoint(x1, y1);
    avatar.setPrinting(false);
    avatar.leadIn = [x0, y0, x1, y1];
};

/**
 * Make the lead-in lines solid once the round starts (the world only takes bodies then)
 */
Game.prototype.addLeadInBodies = function()
{
    var avatar, line, length, steps, i, j;

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        line   = avatar.leadIn;

        if (!line || !avatar.alive) { continue; }

        length = Math.hypot(line[2] - line[0], line[3] - line[1]);
        steps  = Math.max(1, Math.ceil(length / avatar.radius));

        // Up to a little more than a line width behind the head: the head sits there
        avatar.lastBodyX = null;

        for (j = 0; j <= steps && length * (1 - j / steps) > avatar.radius * 2.5; j++) {
            this.world.addBody(this.getTrailBody(
                avatar,
                line[0] + (line[2] - line[0]) * j / steps,
                line[1] + (line[3] - line[1]) * j / steps
            ));
        }

        // The line goes on from its last solid point
        avatar.leadIn = null;
        avatar.body.num = avatar.bodyCount;
    }
};

/**
 * Find a spawn position the mode is happy with (gives up after a while)
 *
 * @param {Number} radius
 *
 * @return {Array}
 */
Game.prototype.getSpawnPosition = function(radius)
{
    // Achtung: anywhere at least two turning circles (70 px) from every wall
    var border   = Math.max(0, Math.min(Achtung.toUnits(Achtung.spawnMargin) - radius, this.size / 3)) / this.size,
        position = this.world.getRandomPosition(radius, border);

    for (var tries = 0; tries < 200 && !this.isPositionAllowed(position[0], position[1], radius); tries++) {
        position = this.world.getRandomPosition(radius, border);
    }

    return position;
};

/**
 * Spawn direction: away from the walls, and in the black hole mode not straight into it
 *
 * @param {Number} x
 * @param {Number} y
 *
 * @return {Number}
 */
Game.prototype.getSpawnDirection = function(x, y)
{
    if (this.room.config.getMode() === 'classic') {
        // Achtung: any direction, walls included (they are at least 70 px away)
        return Math.random() * Math.PI * 2;
    }

    var margin = this.size > 160 ? 20 / this.size : this.spawnAngleMargin;

    return this.world.getRandomDirection(x, y, Math.min(this.spawnAngleMargin, margin));
};

/**
 * On start
 */
Game.prototype.onStart = function()
{
    this.emit('game:start', {game: this});

    this.mode.onStart();
    this.experiments.onStart();

    this.world.activate();
    this.addLeadInBodies();

    // Achtung: the curves draw their line from the very first step
    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        if (this.avatars.items[i].alive) {
            this.avatars.items[i].printManager.start();
        }
    }

    BaseGame.prototype.onStart.call(this);
};

/**
 * On stop
 */
Game.prototype.onStop = function()
{
    this.emit('game:stop', {game: this});

    this.mode.onStop();
    this.experiments.onStop();

    BaseGame.prototype.onStop.call(this);

    if (this.ended) {
        return;
    }

    var won = this.match && this.match.places ? this.match.places[0].entry.avatar : this.isWon();

    if (won) {
        if (won instanceof Avatar) {
            this.gameWinner = won;
        }
        this.end();
    } else {
        this.newRound();
    }
};

/**
 * Set borderless
 *
 * @param {Boolean} borderless
 */
Game.prototype.setBorderless = function(borderless)
{
    if (this.borderless !== borderless) {
        BaseGame.prototype.setBorderless.call(this, borderless);
        this.emit('borderless', this.borderless);
    }
};

/**
 * FIN DU GAME
 *
 * @param {Boolean} stopped The host stopped the game (it may not even have started)
 */
Game.prototype.end = function(stopped)
{
    var results;

    if (this.ended) {
        return;
    }

    if (stopped === true) {
        this.stopped = true;
        this.ended   = true;
        this.started = true;
        this.inRound = false;
    } else if (this.started && this.experiments) {
        this.experiments.onEnd();
    }

    if (this.match && this.started && stopped !== true) {
        // A problem with the stats must never take the server down
        try {
            results = this.match.settle();
        } catch (error) {
            results = null;
            console.error('A match could not be counted:', error);
        }

        if (this.isRanked()) {
            this.places = results ? results.map(function (result) { return result.player; }) : null;
            this.emit('ranked:result', results);
        }
    }

    if (BaseGame.prototype.end.call(this)) {
        this.ended = true;
        this.avatars.clear();
        this.world.clear();
        this.zone = null;
        this.mode.destroy();
        this.experiments.destroy();

        delete this.world;
        delete this.avatars;
        delete this.deaths;
        delete this.bonusManager;
        delete this.controller;
    }
};
