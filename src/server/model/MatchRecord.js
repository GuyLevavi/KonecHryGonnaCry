/**
 * What happened in a game, for the stats and the ratings.
 *
 * Ranked: who plays is fixed when the game starts, and they all get rated, stay or leave.
 * Casual: counts when at least two signed-in people play. Whoever leaves for good is not counted.
 *
 * @param {Game} game
 * @param {Ranking} ranking
 */
function MatchRecord(game, ranking)
{
    this.game    = game;
    this.ranking = ranking;
    this.ranked  = game.room.config.ranked;
    this.mode    = game.room.config.getMode();
    this.start   = Date.now();
    this.entries = [];
    this.places  = null;

    game.avatars.items.forEach(this.add, this);
}

/**
 * Fewest players for a ranked match, and fewest signed-in people for a casual game to count
 *
 * @type {Number}
 */
MatchRecord.minPlayers = 2;

/**
 * Time a player can be away in total during a ranked match, all disconnections added up
 *
 * @type {Number}
 */
MatchRecord.awayTime = 60000;

/**
 * When everyone leaves within this time, it was the network, not someone quitting: the score decides
 *
 * @type {Number}
 */
MatchRecord.outageTime = 10000;

/**
 * Add a curve
 *
 * @param {Avatar} avatar
 */
MatchRecord.prototype.add = function(avatar)
{
    // The time away counts per match
    avatar.player.awayTime = 0;

    this.entries.push({
        avatar: avatar, player: avatar.player, account: avatar.player.account, left: null,
        kills: 0, walls: 0, own: 0, others: 0
    });
};

/**
 * Find the entry of a curve
 *
 * @param {Avatar} avatar
 *
 * @return {Object}
 */
MatchRecord.prototype.get = function(avatar)
{
    return this.entries.find(function (entry) { return entry.avatar === avatar; });
};

/**
 * A curve left the game (it may come back)
 *
 * @param {Avatar} avatar
 */
MatchRecord.prototype.onLeave = function(avatar)
{
    var entry = this.get(avatar);

    if (entry) { entry.left = Date.now(); }
};

/**
 * A curve crashed
 *
 * @param {Avatar} avatar
 * @param {Avatar|null} killer
 * @param {String|null} reason What did it, when it was neither a line nor a wall
 */
MatchRecord.prototype.onDeath = function(avatar, killer, reason)
{
    var entry = this.get(avatar), by = killer ? this.get(killer) : null;

    if (!entry || (killer && !by)) { return; }

    if (!killer) {
        // Storm, black hole, hot potato: not a wall
        entry.walls += reason ? 0 : 1;
    } else if (killer === avatar) {
        entry.own++;
    } else {
        entry.others++;
        by.kills++;
    }
};

/**
 * Is this player out for good? (not just reconnecting)
 *
 * @param {Object} entry
 *
 * @return {Boolean}
 */
MatchRecord.prototype.isGone = function(entry)
{
    return !entry.avatar.present && !entry.player.held;
};

/**
 * Did everyone drop out at about the same time?
 *
 * @return {Boolean}
 */
MatchRecord.prototype.isOutage = function()
{
    var times = this.entries.map(function (entry) { return entry.left; });

    return this.entries.every(function (entry) { return !entry.avatar.present; }) &&
        Math.max.apply(null, times) - Math.min.apply(null, times) < MatchRecord.outageTime;
};

/**
 * The match is won: whoever leaves from now on keeps their place
 */
MatchRecord.prototype.decide = function()
{
    this.places = this.places || this.getPlaces();
};

/**
 * Places, best first: the winner, by score, then those who left, the first to leave last
 *
 * @return {Array} [{entry, place}]
 */
MatchRecord.prototype.getPlaces = function()
{
    var match  = this,
        winner = this.game.gameWinner,
        outage = this.isOutage(),
        compare = function (a, b) {
            var goneA = !outage && match.isGone(a), goneB = !outage && match.isGone(b);

            // Battle Royale: the last one alive wins, whatever the score
            if (winner && (a.avatar === winner) !== (b.avatar === winner)) { return a.avatar === winner ? -1 : 1; }

            if (goneA !== goneB) { return goneA ? 1 : -1; }

            return goneA ? b.left - a.left : b.avatar.score - a.avatar.score;
        },
        places = [];

    this.entries.slice().sort(compare).forEach(function (entry, index) {
        var previous = places[index - 1];

        places.push({
            entry: entry,
            place: previous && compare(previous.entry, entry) === 0 ? previous.place : index + 1
        });
    });

    return places;
};

/**
 * The game is over: save it
 *
 * @return {Array|null} What to tell the players after a ranked match. null: it didn't count, or it was casual.
 */
MatchRecord.prototype.settle = function()
{
    var match = this, places = this.places || this.getPlaces(), results,
        getAccount = function (entry) {
            // Casual: who signed out on the way goes on as a guest
            return match.ranked ? entry.account : entry.player.account;
        };

    if (!this.ranked && this.entries.every(function (entry) { return !entry.avatar.present; })) {
        return null;
    }

    if (!this.ranked) {
        places = places.filter(function (item) { return !match.isGone(item.entry); });

        if (places.filter(function (item) { return getAccount(item.entry); }).length < MatchRecord.minPlayers) {
            return null;
        }
    }

    results = this.ranking.record({
        ranked: this.ranked,
        mode: this.mode,
        seconds: Math.round((Date.now() - this.start) / 1000),
        players: places.map(function (item) {
            var entry = item.entry, account = getAccount(entry);

            // Guests take a place, but nothing about them is kept
            return {
                key: account ? account.key : null,
                name: account ? account.name : null,
                place: item.place, score: entry.avatar.score,
                kills: entry.kills, walls: entry.walls, own: entry.own, others: entry.others
            };
        })
    });

    if (!this.ranked) { return null; }

    return places.map(function (item, index) {
        return {
            player: item.entry.player.id,
            place: item.place,
            change: Math.round(results[index].after) - Math.round(results[index].before),
            account: match.ranking.describe(item.entry.account)
        };
    });
};
