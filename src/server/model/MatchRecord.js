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
 * Add a curve
 *
 * @param {Avatar} avatar
 */
MatchRecord.prototype.add = function(avatar)
{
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
    this.get(avatar).left = Date.now();
};

/**
 * A curve crashed
 *
 * @param {Avatar} avatar
 * @param {Avatar|null} killer
 */
MatchRecord.prototype.onDeath = function(avatar, killer)
{
    var entry = this.get(avatar);

    if (!killer) {
        entry.walls++;
    } else if (killer === avatar) {
        entry.own++;
    } else {
        entry.others++;
        this.get(killer).kills++;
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
 * Places, best first: by score, then those who left, the first to leave last
 *
 * @return {Array} [{entry, place}]
 */
MatchRecord.prototype.getPlaces = function()
{
    var match = this,
        compare = function (a, b) {
            var goneA = match.isGone(a), goneB = match.isGone(b);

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
    var match = this, places = this.getPlaces(), results;

    if (this.entries.every(function (entry) { return !entry.avatar.present; })) {
        return null;
    }

    if (!this.ranked) {
        places = places.filter(function (item) { return !match.isGone(item.entry); });

        if (places.filter(function (item) { return item.entry.account; }).length < MatchRecord.minPlayers) {
            return null;
        }
    }

    results = this.ranking.record({
        ranked: this.ranked,
        mode: this.mode,
        seconds: Math.round((Date.now() - this.start) / 1000),
        players: places.map(function (item) {
            var entry = item.entry;

            // Guests take a place, but nothing about them is kept
            return {
                key: entry.account ? entry.account.key : null,
                name: entry.account ? entry.account.name : null,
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
