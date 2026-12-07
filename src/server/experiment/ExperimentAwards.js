/**
 * Awards: silly titles on the results screen, so everyone gets a moment, not just the winner.
 *
 * Tracks kills, survival time, self-crashes, pickups, revenge kills and comebacks over the whole game,
 * then sends the list right before the game ends.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentAwards(manager)
{
    Experiment.call(this, manager);

    this.stats = {};
}

ExperimentAwards.prototype = Object.create(Experiment.prototype);
ExperimentAwards.prototype.constructor = ExperimentAwards;

ExperimentAwards.prototype.name = 'awards';

/**
 * Award list: stat, title, text (with %s for the number), and how many is enough to get it
 *
 * @type {Array}
 */
ExperimentAwards.prototype.awards = [
    {stat: 'kills', title: 'Butcher', text: '%s curves died on your trail', min: 2},
    {stat: 'survival', title: 'Cockroach', text: '%s seconds alive in total', min: 1},
    {stat: 'selfKills', title: 'Kamikaze', text: 'crashed into yourself %s times', min: 2},
    {stat: 'pickups', title: 'Hoarder', text: 'grabbed %s power-ups', min: 3},
    {stat: 'revenge', title: 'Avenger', text: '%s kills from beyond the grave', min: 1},
    {stat: 'walls', title: 'Wall Hugger', text: 'hit the wall %s times', min: 2}
];

/**
 * Most awards shown
 *
 * @type {Number}
 */
ExperimentAwards.prototype.maxAwards = 4;

/**
 * Stats of a curve
 *
 * @param {Avatar} avatar
 *
 * @return {Object}
 */
ExperimentAwards.prototype.get = function(avatar)
{
    if (!this.stats[avatar.id]) {
        this.stats[avatar.id] = {kills: 0, survival: 0, selfKills: 0, pickups: 0, revenge: 0, walls: 0};
    }

    return this.stats[avatar.id];
};

/**
 * Count survival time
 *
 * @param {Number} step
 */
ExperimentAwards.prototype.update = function(step)
{
    for (var avatar, i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.alive) {
            this.get(avatar).survival += step;
        }
    }
};

/**
 * A curve died
 */
ExperimentAwards.prototype.onKill = function(victim, killer, reason)
{
    if (!killer) {
        if (!reason) { this.get(victim).walls++; }
        return;
    }

    if (killer === victim) {
        this.get(victim).selfKills++;
    } else if (reason === 'revenge') {
        this.get(killer).revenge++;
    } else {
        this.get(killer).kills++;
    }
};

/**
 * A curve caught a power-up
 */
ExperimentAwards.prototype.onBonus = function(avatar)
{
    this.get(avatar).pickups++;
};

/**
 * Pick the awards: the best player for each stat, one award per player when possible
 *
 * @return {Array}
 */
ExperimentAwards.prototype.compute = function()
{
    var result = [],
        taken  = {},
        award, best, bestValue, value, id, avatar, i, pass;

    for (pass = 0; pass < 2 && result.length < this.maxAwards; pass++) {
        for (i = 0; i < this.awards.length && result.length < this.maxAwards; i++) {
            award = this.awards[i];

            if (award.given) { continue; }

            best      = null;
            bestValue = 0;

            for (id in this.stats) {
                if (!this.stats.hasOwnProperty(id)) { continue; }

                avatar = this.game.avatars.getById(parseInt(id, 10));
                value  = this.stats[id][award.stat];

                if (award.stat === 'survival') { value = Math.round(value / 1000); }

                // First pass: spread the awards around
                if (!avatar || (pass === 0 && taken[id])) { continue; }

                if (value >= award.min && value > bestValue) {
                    best      = avatar;
                    bestValue = value;
                }
            }

            if (best) {
                award.given = true;
                taken[best.id] = true;
                result.push({avatar: best.id, name: best.name, color: best.color, title: award.title, text: award.text.replace('%s', bestValue)});
            }
        }
    }

    for (i = 0; i < this.awards.length; i++) {
        delete this.awards[i].given;
    }

    return result;
};

/**
 * Game over: send the awards
 */
ExperimentAwards.prototype.onEnd = function()
{
    this.emit({type: 'awards', awards: this.compute()});
};
