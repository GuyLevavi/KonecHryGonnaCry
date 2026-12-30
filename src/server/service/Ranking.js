/**
 * Ranking: everyone's stats, and their rating from ranked matches only.
 *
 * Elo for any number of players: a match counts as one duel for every pair of players, won by
 * whoever placed better. Whatever one player of a pair wins, the other loses, so points can't be
 * made out of nothing: the only way up is to take them from someone.
 *
 * The one thing stored is the list of matches (one JSON line each). Ratings are computed from it
 * at start, so nothing can get out of step, and removing a line undoes a match.
 *
 * @param {String|null} directory null: nothing is written (tests)
 */
function Ranking(directory)
{
    this.file    = directory ? path.join(directory, 'matches.jsonl') : null;
    this.players = new Map();
    this.recent  = [];
    this.matches = [];
    this.torn    = false;

    if (this.file) {
        fs.mkdirSync(directory, {recursive: true});
        this.load();
    }
}

/**
 * Rating of a new player
 *
 * @type {Number}
 */
Ranking.prototype.initialRating = 1000;

/**
 * Most points a match can move
 *
 * @type {Number}
 */
Ranking.prototype.factor = 32;

/**
 * Two players' matches against each other in this time count in full up to pairLimit,
 * then each pairHalf more halve what they are worth: no farming a friend all night
 *
 * @type {Number}
 */
Ranking.prototype.pairTime  = 24 * 3600 * 1000;
Ranking.prototype.pairLimit = 10;
Ranking.prototype.pairHalf  = 5;

/**
 * Matches before a rating means something
 *
 * @type {Number}
 */
Ranking.prototype.provisionalGames = 5;

/**
 * Off the leaderboard after this long without a ranked match: no sitting on the first place
 *
 * @type {Number}
 */
Ranking.prototype.activeTime = 60 * 24 * 3600 * 1000;

/**
 * Read the matches
 */
Ranking.prototype.load = function()
{
    var content, lines, match, i;

    // Fails here, at start, if the file can't be written: better than losing a match later
    fs.closeSync(fs.openSync(this.file, 'a'));

    content = fs.readFileSync(this.file, 'utf8');
    lines   = content.split('\n');

    for (i = 0; i < lines.length; i++) {
        if (!lines[i].trim()) { continue; }

        try {
            match = JSON.parse(lines[i]);
            this.apply(match);
        } catch (error) {
            console.error('Ranking: line %s of %s skipped (%s).', i + 1, this.file, error.message);
        }
    }

    // The server died while writing: don't glue the next match to the broken line
    if (content && content.charAt(content.length - 1) !== '\n') {
        fs.appendFileSync(this.file, '\n');
    }

    console.info('Ranking: %s players in %s.', this.players.size, this.file);
};

/**
 * Record a match and update the stats and ratings
 *
 * @param {Object} match {ranked, mode, seconds, players: [{key, name, place, score, kills, walls, own, others}]}
 *                       place 1 is the winner, equal places are a draw, key is null for guests (casual only)
 *
 * @return {Array|null} [{key, before, after}], null for a casual game
 */
Ranking.prototype.record = function(match)
{
    var changes, file, line;

    match   = Object.assign({at: Date.now()}, match);
    changes = this.apply(match);

    if (this.file) {
        try {
            // After a failed write, start on a new line: half a match may be in the way
            line = Buffer.from((this.torn ? '\n' : '') + JSON.stringify(match) + '\n');
            file = fs.openSync(this.file, 'a');

            if (fs.writeSync(file, line) !== line.length) { throw new Error('the disk is full'); }

            fs.fsyncSync(file);
            this.torn = false;
        } catch (error) {
            this.torn = true;
            console.error('Ranking: a match could not be saved and will be lost at the next restart!', error.message);
        } finally {
            if (file) { fs.closeSync(file); }
        }
    }

    return changes;
};

/**
 * Apply a match to the stats, and to the ratings if it was ranked
 *
 * @param {Object} match
 *
 * @return {Array|null} [{key, before, after}], null for a casual game
 */
Ranking.prototype.apply = function(match)
{
    var ranking = this,
        ranked  = match.ranked === true,
        known   = match.players.filter(function (player) { return player.key !== null; }),
        changes = null;

    if (typeof(match.at) !== 'number' || known.length < 2 || (ranked && known.length !== match.players.length) ||
        new Set(known.map(function (player) { return player.key; })).size !== known.length ||
        !known.every(function (player) { return typeof(player.key) === 'string' && player.place >= 1; })) {
        throw new Error('not a valid match');
    }

    if (ranked) {
        changes = this.rate(match);
    }

    known.forEach(function (player, index) {
        var record = ranking.getPlayer(player.key),
            stats  = ranked ? record.ranked : record.casual;

        record.name = player.name;

        if (ranked) {
            record.rating = changes[index].after;
        }

        stats.games++;
        stats.wins  += player.place === 1 ? 1 : 0;
        stats.kills += player.kills || 0;
        stats.last   = match.at;

        ranking.players.set(player.key, record);
    });

    this.matches.push({match: match, changes: changes});

    return changes;
};

/**
 * Compute what a ranked match does to the ratings
 *
 * @param {Object} match
 *
 * @return {Array} [{key, before, after}]
 */
Ranking.prototype.rate = function(match)
{
    var ranking = this,
        players = match.players,
        keys    = players.map(function (player) { return player.key; }),
        changes, i, j, points;

    this.recent = this.recent.filter(function (recent) { return recent.at > match.at - ranking.pairTime; });

    changes = keys.map(function (key) {
        var rating = ranking.getPlayer(key).rating;

        return {key: key, before: rating, after: rating};
    });

    for (i = 0; i < players.length; i++) {
        for (j = i + 1; j < players.length; j++) {
            points = this.factor / (players.length - 1) *
                this.getPairWeight(keys[i], keys[j]) *
                (this.getOutcome(players[i].place, players[j].place) - this.getExpected(changes[i].before, changes[j].before));

            changes[i].after += points;
            changes[j].after -= points;
        }
    }

    this.recent.push({at: match.at, keys: keys});

    return changes;
};

/**
 * Result of a duel for the first player: 1 won, 0 lost, 0.5 draw
 *
 * @return {Number}
 */
Ranking.prototype.getOutcome = function(place, other)
{
    return place === other ? 0.5 : (place < other ? 1 : 0);
};

/**
 * Expected result of a duel for the first player
 *
 * @return {Number}
 */
Ranking.prototype.getExpected = function(rating, other)
{
    return 1 / (1 + Math.pow(10, (other - rating) / 400));
};

/**
 * How much the next match between two players counts
 *
 * @param {String} a
 * @param {String} b
 *
 * @return {Number} 0 to 1
 */
Ranking.prototype.getPairWeight = function(a, b)
{
    var count = this.recent.filter(function (match) {
        return match.keys.indexOf(a) >= 0 && match.keys.indexOf(b) >= 0;
    }).length;

    return count < this.pairLimit ? 1 : Math.pow(0.5, (count - this.pairLimit + 1) / this.pairHalf);
};

/**
 * Get a player, new ones included
 *
 * @param {String} key
 *
 * @return {Object}
 */
Ranking.prototype.getPlayer = function(key)
{
    return this.players.get(key) || {
        name: null,
        rating: this.initialRating,
        ranked: {games: 0, wins: 0, kills: 0, last: 0},
        casual: {games: 0, wins: 0, kills: 0, last: 0}
    };
};

/**
 * What everyone may know about an account. The key stays on the server.
 *
 * @param {Object} account {key, name}
 *
 * @return {Object}
 */
Ranking.prototype.describe = function(account)
{
    var player = this.getPlayer(account.key);

    return {
        name: account.name,
        rating: Math.round(player.rating),
        games: player.ranked.games,
        provisional: player.ranked.games < this.provisionalGames
    };
};

/**
 * A public leaderboard, best first. Ranked: by rating, after enough matches. Casual: by wins.
 *
 * @param {Boolean} ranked
 * @param {String|null} me
 *
 * @return {Array}
 */
Ranking.prototype.getLeaderboard = function(ranked, me)
{
    var list = [], since = Date.now() - this.activeTime, minimum = ranked ? this.provisionalGames : 1;

    this.players.forEach(function (player, key) {
        var stats = ranked ? player.ranked : player.casual;

        if (stats.games >= minimum && stats.last > since) {
            list.push({player: player, stats: stats, key: key});
        }
    });

    list.sort(function (a, b) {
        return ranked ?
            b.player.rating - a.player.rating :
            b.stats.wins - a.stats.wins || a.stats.games - b.stats.games;
    });

    return list.slice(0, 100).map(function (item, index) {
        return {
            place: index + 1,
            name: item.player.name,
            rating: ranked ? Math.round(item.player.rating) : null,
            games: item.stats.games,
            wins: item.stats.wins,
            winRate: Math.round(100 * item.stats.wins / item.stats.games),
            kills: item.stats.kills,
            me: item.key === me
        };
    });
};

/**
 * Everything about one person, for their eyes only
 *
 * @param {String} key
 *
 * @return {Object}
 */
Ranking.prototype.getPrivateStats = function(key)
{
    var player  = this.getPlayer(key),
        stats   = {
            rating: Math.round(player.rating), needed: Math.max(0, this.provisionalGames - player.ranked.games),
            ranked: player.ranked, casual: player.casual,
            seconds: 0, walls: 0, own: 0, others: 0, best: Math.round(player.rating), rivals: [], recent: []
        },
        rivals  = new Map(), ranking = this;

    this.matches.forEach(function (item) {
        var match = item.match,
            index = match.players.findIndex(function (other) { return other.key === key; }),
            mine  = match.players[index],
            change = null;

        if (!mine) { return; }

        stats.seconds += match.seconds || 0;
        stats.walls   += mine.walls || 0;
        stats.own     += mine.own || 0;
        stats.others  += mine.others || 0;

        if (item.changes) {
            change     = Math.round(item.changes[index].after) - Math.round(item.changes[index].before);
            stats.best = Math.max(stats.best, Math.round(item.changes[index].after));
        }

        match.players.forEach(function (other) {
            var rival;

            if (other === mine || other.key === null) { return; }

            rival = rivals.get(other.key) || {name: null, games: 0, ahead: 0, behind: 0};
            rival.name = ranking.getPlayer(other.key).name;
            rival.games++;
            rival.ahead  += mine.place < other.place ? 1 : 0;
            rival.behind += mine.place > other.place ? 1 : 0;
            rivals.set(other.key, rival);
        });

        stats.recent.push({
            at: match.at, ranked: match.ranked === true, mode: match.mode, place: mine.place,
            players: match.players.length, score: mine.score, change: change
        });
    });

    stats.recent = stats.recent.slice(-20).reverse();
    stats.rivals = Array.from(rivals.values()).sort(function (a, b) { return b.games - a.games; }).slice(0, 20);

    return stats;
};
