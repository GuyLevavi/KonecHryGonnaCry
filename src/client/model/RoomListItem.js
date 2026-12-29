/**
 * Room list item
 *
 * @param {String} name
 * @param {Number} players
 * @param {Boolean} game
 * @param {Boolean} open
 * @param {Boolean} ranked
 */
function RoomListItem(name, players, game, open, ranked)
{
    this.name     = name;
    this.players  = players;
    this.game     = game;
    this.open     = open;
    this.ranked   = ranked;
    this.password = '';
}

/**
 * Get url
 *
 * @return {String}
 */
RoomListItem.prototype.getUrl = function()
{
    return '/room/' + encodeURIComponent(this.name);
};
