/**
 * Jump: press left and right together to hop over trails.
 * While in the air the curve leaves no trail and can't crash into one (walls still kill).
 *
 * @param {ExperimentManager} manager
 */
function ExperimentJump(manager)
{
    Experiment.call(this, manager);

    this.left     = {};
    this.airborne = {};
}

ExperimentJump.prototype = Object.create(Experiment.prototype);
ExperimentJump.prototype.constructor = ExperimentJump;

ExperimentJump.prototype.name = 'jump';

/**
 * Jumps per round
 *
 * @type {Number}
 */
ExperimentJump.prototype.jumps = 3;

/**
 * Time in the air (ms)
 *
 * @type {Number}
 */
ExperimentJump.prototype.duration = 650;

/**
 * New round
 */
ExperimentJump.prototype.onRoundNew = function()
{
    this.left     = {};
    this.airborne = {};

    for (var i = this.game.avatars.items.length - 1; i >= 0; i--) {
        this.left[this.game.avatars.items[i].id] = this.jumps;
    }

    this.emit({type: 'jumps', jumps: this.jumps});
};

/**
 * Jump!
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
ExperimentJump.prototype.jump = function(avatar)
{
    var printManager = avatar.printManager;

    if (!avatar.alive || this.airborne[avatar.id] > 0 || !(this.left[avatar.id] > 0)) {
        return false;
    }

    this.left[avatar.id]--;
    this.airborne[avatar.id] = this.duration;
    avatar.graceTime = Math.max(avatar.graceTime || 0, this.duration);

    // A hole exactly as long as the jump: printing comes back on landing
    if (printManager.active) {
        printManager.setPrinting(false);
        printManager.distance = avatar.velocity * this.duration / 1000;
        printManager.lastX    = avatar.x;
        printManager.lastY    = avatar.y;
    }

    this.emit({type: 'jump', avatar: avatar.id, duration: this.duration, left: this.left[avatar.id]});

    return true;
};

/**
 * Is this curve in the air?
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
ExperimentJump.prototype.isAirborne = function(avatar)
{
    return this.airborne[avatar.id] > 0;
};

/**
 * Update
 *
 * @param {Number} step
 */
ExperimentJump.prototype.update = function(step)
{
    for (var id in this.airborne) {
        if (this.airborne.hasOwnProperty(id)) {
            this.airborne[id] -= step;

            if (this.airborne[id] <= 0) {
                delete this.airborne[id];
            }
        }
    }
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentJump.prototype.getState = function()
{
    var events = [{type: 'jumps', jumps: this.jumps}],
        avatar, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (typeof(this.left[avatar.id]) === 'number' && this.left[avatar.id] !== this.jumps) {
            events.push({type: 'jump', avatar: avatar.id, duration: 0, left: this.left[avatar.id]});
        }
    }

    return events;
};
