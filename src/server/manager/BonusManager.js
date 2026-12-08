/**
 * Bonus Manager
 *
 * @param {Game} game
 */
function BonusManager(game, bonuses, rate)
{
    BaseBonusManager.call(this, game);

    this.world           = this.createWorld();
    this.popingTimeout   = null;
    this.bonusTypes      = bonuses;
    this.bonusPopingTime = this.bonusPopingTime - ((this.bonusPopingTime/2) * rate);

    this.popBonus = this.popBonus.bind(this);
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
};

/**
 * Stop
 */
BonusManager.prototype.stop = function()
{
    if (this.popingTimeout) {
        this.popingTimeout = clearTimeout(this.popingTimeout);
    }

    BaseBonusManager.prototype.stop.call(this);
};

/**
 * Clear
 */
BonusManager.prototype.clear = function()
{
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

        this.spawnRandom();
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

    return this.add(new (bonusType)(position[0], position[1], position[2]));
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
    if (this.game.planet) {
        return this.getRandomPlanetPosition(radius, border);
    }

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
    this.world = this.createWorld();
};

/**
 * Bonus collision world (flat or planet)
 *
 * @return {World}
 */
BonusManager.prototype.createWorld = function()
{
    return this.game.planet ? new PlanetWorld(this.game.planet) : new World(this.game.size, 1);
};

/**
 * A free random position on the planet
 *
 * @param {Number} radius
 * @param {Number} border
 *
 * @return {Array|null} [x, y, z]
 */
BonusManager.prototype.getRandomPlanetPosition = function(radius, border)
{
    var margin = radius + border * this.game.size,
        body   = new Body(0, 0, margin),
        point;

    for (var tries = 0; tries <= 300; tries++) {
        point  = this.game.planet.getRandomPoint();
        body.x = point[0];
        body.y = point[1];
        body.z = point[2];

        if (this.game.world.testBody(body) && this.world.testBody(body) && this.game.isPositionAllowed(body.x, body.y, margin, body.z)) {
            return point;
        }
    }

    return null;
};
