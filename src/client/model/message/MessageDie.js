/**
 * Die message
 *
 * @param {Player} deadPlayer
 * @param {Player} killerPlayer
 * @param {Boolean} old
 */
function MessageDie(deadPlayer, killerPlayer, old, reason)
{
    this.deadPlayer   = deadPlayer;
    this.killerPlayer = killerPlayer;
    this.old          = old;
    this.reason       = reason || null;
    this.type         = this.resolveType();
}

/**
 * Resolve type
 *
 * @return {String}
 */
MessageDie.prototype.resolveType = function()
{
    if (this.reason) {
        return this.reason;
    }

    if (!this.killerPlayer) {
        return 'wall';
    }

    if (this.deadPlayer.equal(this.killerPlayer)) {
        return 'suicide';
    }

    return this.old ? 'crash' : 'kill';
};
