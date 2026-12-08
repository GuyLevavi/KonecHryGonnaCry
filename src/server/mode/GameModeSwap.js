/**
 * Body Swap: every few seconds, all living curves swap places (and directions).
 *
 * Rules (room settings, on by default):
 * - swapPreview: who takes which body is decided at the warning and shown to everyone,
 *   so you can steer the body you're leaving into a trap. A crash soon after a swap
 *   is credited to the body's previous owner.
 * - swapSpeedUp: each swap comes sooner than the last.
 *
 * @param {Game} game
 */
function GameModeSwap(game)
{
    GameMode.call(this, game);

    this.timer   = 0;
    this.warned  = false;
    this.plan    = null;
    this.count   = 0;
    this.clock   = 0;
    this.origins = {};
}

GameModeSwap.prototype = Object.create(GameMode.prototype);
GameModeSwap.prototype.constructor = GameModeSwap;

GameModeSwap.prototype.name = 'swap';

/**
 * Warning before a swap (ms)
 *
 * @type {Number}
 */
GameModeSwap.prototype.warning = 2000;

/**
 * Warning before a swap when the targets are shown (ms)
 *
 * @type {Number}
 */
GameModeSwap.prototype.previewWarning = 3000;

/**
 * Collision grace after a swap (ms)
 *
 * @type {Number}
 */
GameModeSwap.prototype.grace = 400;

/**
 * A crash this soon after a swap is a set-up by the body's previous owner (ms)
 *
 * @type {Number}
 */
GameModeSwap.prototype.setupTime = 3000;

/**
 * Speed-up rule: first interval, how much each swap takes off, shortest interval (ms)
 *
 * @type {Number}
 */
GameModeSwap.prototype.speedUpStart = 12000;
GameModeSwap.prototype.speedUpStep  = 1500;
GameModeSwap.prototype.speedUpMin   = 5000;

/**
 * Time until the next swap
 *
 * @return {Number}
 */
GameModeSwap.prototype.getInterval = function()
{
    if (this.isRuleOn('swapSpeedUp')) {
        return Math.max(this.speedUpMin, this.speedUpStart - this.count * this.speedUpStep);
    }

    return 9000 + Math.random() * 6000;
};

/**
 * Warning time
 *
 * @return {Number}
 */
GameModeSwap.prototype.getWarning = function()
{
    return this.isRuleOn('swapPreview') ? this.previewWarning : this.warning;
};

/**
 * On new round
 */
GameModeSwap.prototype.onRoundNew = function()
{
    this.plan    = null;
    this.count   = 0;
    this.clock   = 0;
    this.origins = {};
};

/**
 * On start
 */
GameModeSwap.prototype.onStart = function()
{
    this.count  = 0;
    this.timer  = 3000 + this.getInterval();
    this.warned = false;
    this.plan   = null;
};

/**
 * Update
 *
 * @param {Number} step
 */
GameModeSwap.prototype.update = function(step)
{
    this.clock += step;

    if (!this.game.inRound || this.game.getAliveAvatars().count() < 2) { return; }

    this.timer -= step;

    if (!this.warned && this.timer <= this.getWarning()) {
        this.warned = true;
        this.plan   = this.makePlan();
        this.game.emit('mode', {type: 'swap', delay: Math.round(this.timer), plan: this.isRuleOn('swapPreview') ? this.serializePlan(this.plan) : null});
    }

    if (this.timer <= 0) {
        this.swap();
        this.count++;
        this.timer  = this.getInterval();
        this.warned = false;
    }
};

/**
 * Decide who takes which body: a random cycle through every living curve
 *
 * @return {Array} [avatar, body owner] pairs
 */
GameModeSwap.prototype.makePlan = function()
{
    var alive = this.game.getAliveAvatars().items.slice(0),
        plan  = [],
        i, j, tmp;

    for (i = alive.length - 1; i > 0; i--) {
        j        = Math.floor(Math.random() * (i + 1));
        tmp      = alive[i];
        alive[i] = alive[j];
        alive[j] = tmp;
    }

    for (i = 0; i < alive.length; i++) {
        plan.push([alive[i], alive[(i + 1) % alive.length]]);
    }

    return plan;
};

/**
 * Plan for the clients: [avatar id, body owner id] pairs
 *
 * @param {Array} plan
 *
 * @return {Array}
 */
GameModeSwap.prototype.serializePlan = function(plan)
{
    return plan.map(function (pair) { return [pair[0].id, pair[1].id]; });
};

/**
 * Is the plan still valid (nobody in it died)?
 *
 * @param {Array} plan
 *
 * @return {Boolean}
 */
GameModeSwap.prototype.isPlanValid = function(plan)
{
    if (!plan || plan.length !== this.game.getAliveAvatars().count()) { return false; }

    for (var i = plan.length - 1; i >= 0; i--) {
        if (!plan[i][0].alive || !plan[i][1].alive) { return false; }
    }

    return true;
};

/**
 * Swap every living curve with another one
 */
GameModeSwap.prototype.swap = function()
{
    var plan = this.plan,
        states, avatar, state, i;

    // Someone died during the warning: drop them from the cycle, keeping the order
    if (!this.isPlanValid(plan)) {
        plan = plan ? plan.map(function (pair) { return pair[0]; }).filter(function (avatar) { return avatar.alive; }) : [];

        if (plan.length !== this.game.getAliveAvatars().count()) {
            plan = this.makePlan();
        } else {
            plan = plan.map(function (avatar, index) { return [avatar, plan[(index + 1) % plan.length]]; });
        }
    }

    this.plan = null;

    states = plan.map(function (pair) { return [pair[1].x, pair[1].y, pair[1].angle, pair[1], pair[1].z, pair[1].heading.slice(0)]; });

    for (i = 0; i < plan.length; i++) {
        avatar = plan[i][0];
        state  = states[i];

        avatar.graceTime = this.grace;
        avatar.setPosition(state[0], state[1], state[4]);

        if (this.game.planet) {
            avatar.setHeading(state[5]);
        } else {
            avatar.setAngle(state[2]);
        }

        avatar.printManager.lastX = state[0];
        avatar.printManager.lastY = state[1];
        avatar.printManager.lastZ = state[4];

        this.origins[avatar.id] = {owner: state[3], at: this.clock};
    }

    this.game.emit('mode', {type: 'swap', delay: 0});
};

/**
 * A crash right after a swap is credited to whoever drove that body before
 *
 * @param {Avatar} avatar
 * @param {Body|null} killer
 * @param {String|null} reason
 *
 * @return {Object|null}
 */
GameModeSwap.prototype.creditKill = function(avatar, killer, reason)
{
    var origin = this.origins[avatar.id];

    if (reason || !origin || !this.isRuleOn('swapPreview')) { return null; }
    if (origin.owner === avatar || this.clock - origin.at > this.setupTime) { return null; }

    return {killer: this.blame(origin.owner), reason: 'setup'};
};

/**
 * Clean up
 */
GameModeSwap.prototype.destroy = function()
{
    this.plan    = null;
    this.origins = {};
    GameMode.prototype.destroy.call(this);
};
