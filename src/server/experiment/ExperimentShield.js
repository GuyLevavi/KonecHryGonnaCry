/**
 * Underdog shield: from the second round on, the last-place player (the bottom third with 6 or more players)
 * starts the round with a shield that absorbs one crash into a trail.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentShield(manager)
{
    Experiment.call(this, manager);

    this.shields = {};
}

ExperimentShield.prototype = Object.create(Experiment.prototype);
ExperimentShield.prototype.constructor = ExperimentShield;

ExperimentShield.prototype.name = 'shield';

/**
 * Time the curve can't crash after the shield breaks (ms), to get out of the trail it hit
 *
 * @type {Number}
 */
ExperimentShield.prototype.breakGrace = 450;

/**
 * Players from which the bottom third (instead of last place only) gets a shield
 *
 * @type {Number}
 */
ExperimentShield.prototype.thirdFrom = 6;

/**
 * New round: hand out shields to the underdogs
 */
ExperimentShield.prototype.onRoundNew = function()
{
    var ids = this.getUnderdogs(), i;

    this.shields = {};

    for (i = 0; i < ids.length; i++) {
        this.shields[ids[i]] = true;
    }

    this.emit({type: 'shields', avatars: ids});
};

/**
 * Who gets a shield this round? Nobody until somebody has scored.
 *
 * @return {Array} avatar ids
 */
ExperimentShield.prototype.getUnderdogs = function()
{
    var avatars = this.game.avatars.filter(function () { return this.present; }).items.slice(0),
        count, lowest, i, ids = [];

    if (avatars.length < 2) { return ids; }

    avatars.sort(function (a, b) { return a.score - b.score; });

    if (avatars[avatars.length - 1].score <= 0) { return ids; }

    count  = avatars.length >= this.thirdFrom ? Math.floor(avatars.length / 3) : 1;
    lowest = avatars[count - 1].score;

    for (i = 0; i < avatars.length; i++) {
        // Ties with the last shielded score get one too, but never the leader
        if (avatars[i].score <= lowest && avatars[i].score < avatars[avatars.length - 1].score) {
            ids.push(avatars[i].id);
        }
    }

    return ids;
};

/**
 * Has this curve a shield?
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
ExperimentShield.prototype.has = function(avatar)
{
    return this.shields[avatar.id] ? true : false;
};

/**
 * Absorb the first crash into a trail
 *
 * @param {Avatar} avatar
 * @param {Body} body
 *
 * @return {Boolean}
 */
ExperimentShield.prototype.absorb = function(avatar, body)
{
    if (!this.shields[avatar.id]) { return false; }

    delete this.shields[avatar.id];
    avatar.graceTime = Math.max(avatar.graceTime || 0, this.breakGrace);
    this.emit({type: 'shield:break', avatar: avatar.id, x: this.round(avatar.x), y: this.round(avatar.y)});

    return true;
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentShield.prototype.getState = function()
{
    var ids = [];

    for (var id in this.shields) {
        if (this.shields.hasOwnProperty(id)) { ids.push(parseInt(id, 10)); }
    }

    return [{type: 'shields', avatars: ids}];
};
