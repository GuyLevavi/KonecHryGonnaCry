/**
 * Player
 *
 * @param {SocketClient} client
 * @param {String} name
 * @param {String} color
 */
function Player(client, name, color)
{
    BasePlayer.call(this, client, name, color);

    this.token     = null;
    this.account   = null;
    this.ranking   = null;
    this.awayTime  = 0;
    this.heldSince = null;
    this.held      = false;
    this.holdTimer = null;
}

Player.prototype = Object.create(BasePlayer.prototype);
Player.prototype.constructor = Player;

/**
 * Serialize
 *
 * @return {Object}
 */
Player.prototype.serialize = function()
{
    var data = BasePlayer.prototype.serialize.call(this);

    data.active = this.client.active && !this.held;
    data.held   = this.held;

    data.account = this.account && this.ranking ? this.ranking.describe(this.account) : null;

    return data;
};
