/**
 * Room list item
 *
 * @param {String} name
 * @param {Number} players
 * @param {Boolean} game
 * @param {Boolean} open
 * @param {Boolean} ranked
 * @param {Number|null} maxPlayers
 */
function RoomListItem(name, players, game, open, ranked, maxPlayers)
{
    this.name     = name;
    this.players  = players;
    this.game     = game;
    this.open     = open;
    this.ranked   = ranked;
    this.maxPlayers = maxPlayers || null;
}

/**
 * Is there no spot left for another player?
 *
 * @return {Boolean}
 */
RoomListItem.prototype.isFull = function()
{
    return this.maxPlayers !== null && this.players >= this.maxPlayers;
};

/**
 * Get url
 *
 * @return {String}
 */
RoomListItem.prototype.getUrl = function()
{
    return '/room/' + encodeURIComponent(this.name);
};
