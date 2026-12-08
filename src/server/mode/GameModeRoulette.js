/**
 * Roulette: every round plays a random mode from the pool (Classic, Hot Potato, Black Hole, Body Swap).
 * It wraps the picked mode and forwards everything to it.
 *
 * @param {Game} game
 */
function GameModeRoulette(game)
{
    GameMode.call(this, game);

    this.current = new GameMode(game);
    this.last    = null;
}

GameModeRoulette.prototype = Object.create(GameMode.prototype);
GameModeRoulette.prototype.constructor = GameModeRoulette;

GameModeRoulette.prototype.name = 'roulette';

/**
 * Pick the next mode, never the same twice in a row
 *
 * @return {String}
 */
GameModeRoulette.prototype.pick = function()
{
    var pool    = BaseRoomConfig.prototype.roulettePool,
        choices = pool.filter(function (mode) { return mode !== this.last; }, this);

    return choices[Math.floor(Math.random() * choices.length)];
};

/**
 * New round: spin
 */
GameModeRoulette.prototype.onRoundNew = function()
{
    var mode = this.pick();

    if (this.current) {
        this.current.destroy();
    }

    this.last    = mode;
    this.current = GameMode.create(this.game, mode);
    this.game.emit('mode', {type: 'roulette', mode: mode, name: BaseRoomConfig.prototype.modes[mode].name});
    this.current.onRoundNew();
};

GameModeRoulette.prototype.onStart = function()
{
    this.current.onStart();
};

GameModeRoulette.prototype.onStop = function()
{
    this.current.onStop();
};

GameModeRoulette.prototype.update = function(step, score)
{
    this.current.update(step, score);
};

GameModeRoulette.prototype.isPositionAllowed = function(x, y, margin)
{
    return this.current.isPositionAllowed(x, y, margin);
};

GameModeRoulette.prototype.creditKill = function(avatar, killer, reason)
{
    return this.current.creditKill(avatar, killer, reason);
};

GameModeRoulette.prototype.onDeath = function(avatar, score, reason)
{
    this.current.onDeath(avatar, score, reason);
};

GameModeRoulette.prototype.isRoundHeld = function()
{
    return this.current.isRoundHeld();
};

GameModeRoulette.prototype.isWon = function()
{
    return this.current.isWon();
};

GameModeRoulette.prototype.getState = function()
{
    return this.current.getState();
};

/**
 * Name of the mode playing this round
 *
 * @return {String}
 */
GameModeRoulette.prototype.getCurrentName = function()
{
    return this.current ? this.current.name : 'classic';
};

GameModeRoulette.prototype.destroy = function()
{
    if (this.current) {
        this.current.destroy();
        this.current = null;
    }

    GameMode.prototype.destroy.call(this);
};
