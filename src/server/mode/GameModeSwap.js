/**
 * Body Swap: every few seconds, all living curves swap places (and directions).
 *
 * @param {Game} game
 */
function GameModeSwap(game)
{
    GameMode.call(this, game);

    this.timer  = 0;
    this.warned = false;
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
 * Collision grace after a swap (ms)
 *
 * @type {Number}
 */
GameModeSwap.prototype.grace = 400;

/**
 * Random time until the next swap
 *
 * @return {Number}
 */
GameModeSwap.prototype.getInterval = function()
{
    return 9000 + Math.random() * 6000;
};

/**
 * On start
 */
GameModeSwap.prototype.onStart = function()
{
    this.timer  = 3000 + this.getInterval();
    this.warned = false;
};

/**
 * Update
 *
 * @param {Number} step
 */
GameModeSwap.prototype.update = function(step)
{
    if (!this.game.inRound || this.game.getAliveAvatars().count() < 2) { return; }

    this.timer -= step;

    if (!this.warned && this.timer <= this.warning) {
        this.warned = true;
        this.game.emit('mode', {type: 'swap', delay: Math.round(this.timer)});
    }

    if (this.timer <= 0) {
        this.swap();
        this.timer  = this.getInterval();
        this.warned = false;
    }
};

/**
 * Swap every living curve with another one
 */
GameModeSwap.prototype.swap = function()
{
    var alive = this.game.getAliveAvatars().items.slice(0),
        states, avatar, state, i, j, tmp;

    for (i = alive.length - 1; i > 0; i--) {
        j        = Math.floor(Math.random() * (i + 1));
        tmp      = alive[i];
        alive[i] = alive[j];
        alive[j] = tmp;
    }

    states = alive.map(function (avatar) { return [avatar.x, avatar.y, avatar.angle, avatar.z, avatar.heading.slice(0)]; });

    for (i = 0; i < alive.length; i++) {
        avatar = alive[i];
        state  = states[(i + 1) % alive.length];

        avatar.graceTime = this.grace;
        avatar.setPosition(state[0], state[1], state[3]);

        if (this.game.planet) {
            avatar.setHeading(state[4]);
        } else {
            avatar.setAngle(state[2]);
        }

        avatar.printManager.lastX = state[0];
        avatar.printManager.lastY = state[1];
        avatar.printManager.lastZ = state[3];
    }

    this.game.emit('mode', {type: 'swap', delay: 0});
};
