/**
 * Game mode: rules layered on top of the classic game.
 *
 * The classic mode is this base class with no changes.
 *
 * @param {Game} game
 */
function GameMode(game)
{
    this.game = game;
}

/**
 * Create the mode handler for a mode name
 *
 * @param {Game} game
 * @param {String} mode
 *
 * @return {GameMode}
 */
GameMode.create = function(game, mode)
{
    switch (mode) {
        case 'royale':
            return new GameModeRoyale(game);
        case 'potato':
            return new GameModePotato(game);
        case 'blackhole':
            return new GameModeBlackHole(game);
        case 'swap':
            return new GameModeSwap(game);
        case 'roulette':
            return new GameModeRoulette(game);
        case 'loop':
            return new GameModeLoop(game);
        default:
            return new GameMode(game);
    }
};

/**
 * Mode name
 *
 * @type {String}
 */
GameMode.prototype.name = 'classic';

/**
 * On new round (avatars are placed after this)
 */
GameMode.prototype.onRoundNew = function() {};

/**
 * On round start, when the curves start moving
 */
GameMode.prototype.onStart = function() {};

/**
 * On round stop
 */
GameMode.prototype.onStop = function() {};

/**
 * Called every frame, after the curves moved
 *
 * @param {Number} step
 * @param {Number} score Score given to a curve dying this frame
 */
GameMode.prototype.update = function(step, score) {};

/**
 * Is this position fine for a spawn or a bonus?
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} margin
 *
 * @return {Boolean}
 */
GameMode.prototype.isPositionAllowed = function(x, y, margin)
{
    return true;
};

/**
 * Does the mode keep its own score? (then deaths score nothing and resolveScores decides)
 *
 * @type {Boolean}
 */
GameMode.prototype.customScore = false;

/**
 * Can the round end because one curve is left? Modes with several lives say no.
 *
 * @return {Boolean}
 */
GameMode.prototype.canEndRound = function()
{
    return true;
};

/**
 * A curve died (only called when customScore is on)
 *
 * @param {Avatar} avatar
 * @param {Body|null} killer
 * @param {String} reason
 */
GameMode.prototype.onKill = function(avatar, killer, reason) {};

/**
 * Round scores (only called when customScore is on)
 *
 * @return {Avatar|null} The round winner
 */
GameMode.prototype.resolveScores = function()
{
    return null;
};

/**
 * Should the game end now? null: let the classic rules decide.
 *
 * @return {Avatar|Boolean|null}
 */
GameMode.prototype.isWon = function()
{
    return null;
};

/**
 * Current state, sent to spectators joining mid-game
 *
 * @return {Object|null}
 */
GameMode.prototype.getState = function()
{
    return null;
};

/**
 * Send the mode state to everyone
 */
GameMode.prototype.emitState = function()
{
    var state = this.getState();

    if (state) {
        this.game.emit('mode', state);
    }
};

/**
 * Pick a random living avatar
 *
 * @param {Avatar} except
 *
 * @return {Avatar|null}
 */
GameMode.prototype.getRandomAlive = function(except)
{
    var alive = this.game.avatars.filter(function () { return this.alive && this !== except; }).items;

    return alive.length ? alive[Math.floor(Math.random() * alive.length)] : null;
};

/**
 * Distance between two points
 *
 * @return {Number}
 */
GameMode.prototype.getDistance = function(fromX, fromY, toX, toY)
{
    return Math.sqrt(Math.pow(fromX - toX, 2) + Math.pow(fromY - toY, 2));
};

/**
 * Clean up
 */
GameMode.prototype.destroy = function()
{
    this.game = null;
};
