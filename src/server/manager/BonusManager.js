/**
 * Bonus Manager
 *
 * @param {Game} game
 */
function BonusManager(game, bonuses, rate)
{
    BaseBonusManager.call(this, game);

    this.world           = new World(this.game.size, 1);
    this.popingTimeout   = null;
    this.flashInterval   = null;
    this.morePowerUps    = false;
    // Flash power-ups spawn the Flash way (each one on its own every frame); the rest on Curvytron's timer
    this.flashTypes      = bonuses.filter(function (type) { return type.prototype.chance > 0; });
    this.bonusTypes      = bonuses.filter(function (type) { return !(type.prototype.chance > 0); });
    this.bonusPopingTime = this.bonusPopingTime - ((this.bonusPopingTime/2) * rate);

    this.popBonus = this.popBonus.bind(this);
    this.flashFrame = this.flashFrame.bind(this);
}

BonusManager.prototype = Object.create(BaseBonusManager.prototype);
BonusManager.prototype.constructor = BonusManager;

/**
 * Start
 */
BonusManager.prototype.start = function()
{
    BaseBonusManager.prototype.start.call(this);

    this.world.activate();

    if (this.bonusTypes.length) {
        this.popingTimeout = setTimeout(this.popBonus, this.getRandomPopingTime());
    }

    if (this.flashTypes.length) {
        this.flashInterval = setInterval(this.flashFrame, 1000 / Achtung.fps);
    }
};

/**
 * One Flash frame: every power-up type gets its own roll, 1 in (chance * fps), or four times
 * likelier while "More" is on. No cap and no overlap check, like the original.
 */
BonusManager.prototype.flashFrame = function()
{
    // Nothing new appears once the round is over: the Flash game freezes
    if (!this.game.inRound) { return; }

    var types = this.getFlashSpawns(Math.random), i;

    for (i = 0; i < types.length; i++) {
        this.spawnFlash(types[i]);
    }
};

/**
 * Which Flash power-ups spawn this frame
 *
 * @param {Function} random
 *
 * @return {Array}
 */
BonusManager.prototype.getFlashSpawns = function(random)
{
    var factor = this.morePowerUps ? Achtung.morePowerUps : 1,
        spawns = [],
        i;

    for (i = 0; i < this.flashTypes.length; i++) {
        if (random() < factor / this.flashTypes[i].prototype.chance / Achtung.fps) {
            spawns.push(this.flashTypes[i]);
        }
    }

    return spawns;
};

/**
 * Spawn a Flash power-up anywhere on the field, at least its radius from the walls
 *
 * @param {Function} BonusType
 *
 * @return {Boolean}
 */
BonusManager.prototype.spawnFlash = function(BonusType)
{
    var radius = BonusType.prototype.radius;

    return this.add(new BonusType(
        this.game.world.getRandomPoint(radius),
        this.game.world.getRandomPoint(radius)
    ));
};

/**
 * "More" power-up on or off
 *
 * @param {Boolean} more
 */
BonusManager.prototype.setMorePowerUps = function(more)
{
    this.morePowerUps = more ? true : false;
};

/**
 * Stop
 */
BonusManager.prototype.stop = function()
{
    if (this.popingTimeout) {
        this.popingTimeout = clearTimeout(this.popingTimeout);
    }

    if (this.flashInterval) {
        this.flashInterval = clearInterval(this.flashInterval);
    }

    this.morePowerUps = false;

    BaseBonusManager.prototype.stop.call(this);
};

/**
 * Clear
 */
BonusManager.prototype.clear = function()
{
    this.morePowerUps = false;
    this.world.clear();
    BaseBonusManager.prototype.clear.call(this);
};

/**
 * Make a bonus 'pop'
 */
BonusManager.prototype.popBonus = function ()
{
    if (this.bonusTypes.length) {
        this.popingTimeout = setTimeout(this.popBonus, this.getRandomPopingTime());

        if (this.game.inRound) {
            this.spawnRandom();
        }
    }
};

/**
 * Pop one random bonus now, if there is room for it
 *
 * @return {Boolean}
 */
BonusManager.prototype.spawnRandom = function()
{
    if (this.bonuses.count() >= this.bonusCap) { return false; }

    var bonusType = this.getRandomBonusType();

    if (!bonusType) { return false; }

    var position = this.getRandomPosition(BaseBonus.prototype.radius, this.bonusPopingMargin);

    if (!position) { return false; }

    return this.add(new (bonusType)(position[0], position[1]));
};

/**
 * Get random position
 *
 * @param {Number} radius
 * @param {Number} border
 *
 * @return {Array}
 */
BonusManager.prototype.getRandomPosition = function(radius, border)
{
    var margin = radius + border * this.game.world.size,
        body   = new Body(
            this.game.world.getRandomPoint(margin),
            this.game.world.getRandomPoint(margin),
            margin
        );

    for (var tries = 0; !this.game.world.testBody(body) || !this.world.testBody(body) || !this.game.isPositionAllowed(body.x, body.y, margin); tries++) {
        if (tries > 300) {
            return null;
        }

        body.x = this.game.world.getRandomPoint(margin);
        body.y = this.game.world.getRandomPoint(margin);
    }

    return [body.x, body.y];
};

/**
 * Test if an avatar catches a bonus
 *
 * @param {Avatar} avatar
 */
BonusManager.prototype.testCatch = function(avatar)
{
    if (avatar.body) {
        var body  = this.world.getBody(avatar.body),
            bonus = body ? body.data : null;

        if (bonus && this.remove(bonus)) {
            bonus.applyTo(avatar, this.game);

            if (this.game.experiments) {
                this.game.experiments.onBonus(avatar);
            }
        }
    }
};

/**
 * Add bonus
 *
 * @param {Bonus} bonus
 */
BonusManager.prototype.add = function (bonus)
{
    if (BaseBonusManager.prototype.add.call(this, bonus)) {
        this.world.addBody(bonus.body);
        this.emit('bonus:pop', bonus);

        return true;
    }

    return false;
};

/**
 *  Remove bonus
 *
 * @param {Bonus} bonus
 */
BonusManager.prototype.remove = function(bonus)
{
    if (BaseBonusManager.prototype.remove.call(this, bonus)) {
        this.world.removeBody(bonus.body);
        this.emit('bonus:clear', bonus);

        return true;
    }

    return false;
};

/**
 * Get random printing time
 *
 * @return {Number}
 */
BonusManager.prototype.getRandomPopingTime  = function()
{
    return this.bonusPopingTime * (1 +  Math.random());
};

/**
 * Get random bonus type
 *
 * @return {Bonus}
 */
BonusManager.prototype.getRandomBonusType = function()
{
    if (!this.bonusTypes.length) { return null; }

    var total   = this.bonusTypes.length,
        pot     = [],
        bonuses = [],
        bonus,
        probability,
        bonusType;

    for (var i = 0; i < total; i++) {
        bonusType   = this.bonusTypes[i];
        probability = bonusType.prototype.getProbability(this.game);

        if (probability > 0) {
            bonuses.push(bonusType);
            pot.push(probability + (i > 0 ? pot[pot.length-1] : 0));
        }
    }

    var value = Math.random() * pot[pot.length - 1];

    for (i = 0; i < total; i++) {
        if (value < pot[i]) {
            return bonuses[i];
        }
    }

    return null;
};

/**
 * Update size
 */
BonusManager.prototype.setSize = function()
{
    this.world.clear();
    this.world = new World(this.game.size, 1);
};
