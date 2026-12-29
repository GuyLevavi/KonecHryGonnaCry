/**
 * Room
 *
 * @param {String} name
 * @param {Ranking|null} ranking
 */
function Room(name, ranking)
{
    BaseRoom.call(this, name);

    this.ranking    = ranking || null;

    this.controller = new RoomController(this);
}

Room.prototype = Object.create(BaseRoom.prototype);
Room.prototype.constructor = Room;

/**
 * Can a game start? It takes someone to play, and two people for a ranked match.
 *
 * @return {Boolean}
 */
Room.prototype.canStart = function()
{
    return this.players.count() >= (this.config.ranked ? MatchRecord.minPlayers : 1);
};

/**
 * Is ready
 *
 * @return {Boolean}
 */
Room.prototype.isReady = function()
{
    return this.canStart() && BaseRoom.prototype.isReady.call(this);
};

/**
 * New game
 *
 * @return {Game|null}
 */
Room.prototype.newGame = function()
{
    return this.canStart() ? BaseRoom.prototype.newGame.call(this) : null;
};

/**
 * Is a ranked match being played? Nobody can stop it, kick from it or change its rules then:
 * each of these would let someone out of a match they are losing.
 *
 * @return {Boolean}
 */
Room.prototype.isRankedMatchRunning = function()
{
    return this.game && this.game.match && this.game.match.ranked ? true : false;
};

/**
 * Close
 */
Room.prototype.close = function()
{
    this.emit('close', {room: this});
};

/**
 * Add player
 *
 * @param {Player} player
 */
Room.prototype.addPlayer = function(player)
{
    var result = BaseRoom.prototype.addPlayer.call(this, player);

    if (result) {
        this.emit('player:join', {room: this, player: player});
    }

    return result;
};


/**
 * Remove player
 *
 * @param {Player} player
 */
Room.prototype.removePlayer = function(player)
{
    var result = BaseRoom.prototype.removePlayer.call(this, player);

    if (result) {
        this.emit('player:leave', {room: this, player: player});
    }

    return result;
};
