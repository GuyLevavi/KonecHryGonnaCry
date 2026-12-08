/**
 * Battle Royale: one life per game, a big map and a shrinking safe zone.
 *
 * @param {Game} game
 */
function GameModeRoyale(game)
{
    GameMode.call(this, game);

    this.finished = false;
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
 * On new round
 */
GameModeRoyale.prototype.onRoundNew = function()
{
    this.game.setZone(null);
};

/**
 * On start: the storm starts
 */
GameModeRoyale.prototype.onStart = function()
{
    this.game.setZone(this.game.planet ? PlanetZone.createRoyale(this.game.planet) : Zone.createRoyale(this.game.size));
};

/**
 * On stop: one round is the whole game
 */
GameModeRoyale.prototype.onStop = function()
{
    this.finished = true;
    this.game.setZone(null);
};

/**
 * Spread the spawns out
 */
GameModeRoyale.prototype.isPositionAllowed = function(x, y, margin, z)
{
    var avatar, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.present && avatar.spawned && this.game.getDistance(x, y, z, avatar.x, avatar.y, avatar.z) < this.spawnDistance) {
            return false;
        }
    }

    return !this.game.zone || this.game.zone.contains(x, y, margin, z);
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
