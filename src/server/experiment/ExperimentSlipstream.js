/**
 * Slipstream: driving close along a trail speeds you up (up to +30%), like in Armagetron.
 * Hugging walls becomes a risk worth taking.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentSlipstream(manager)
{
    Experiment.call(this, manager);

    this.boost = {};
}

ExperimentSlipstream.prototype = Object.create(Experiment.prototype);
ExperimentSlipstream.prototype.constructor = ExperimentSlipstream;

ExperimentSlipstream.prototype.name = 'slipstream';

/**
 * Most extra speed (fraction of the normal speed)
 *
 * @type {Number}
 */
ExperimentSlipstream.prototype.maxBoost = 0.3;

/**
 * How close to a trail counts (map units, added to the curve radius)
 *
 * @type {Number}
 */
ExperimentSlipstream.prototype.reach = 2.4;

/**
 * How fast the boost builds up and fades (per ms)
 *
 * @type {Number}
 */
ExperimentSlipstream.prototype.ramp = 0.0015;

/**
 * New round
 */
ExperimentSlipstream.prototype.onRoundNew = function()
{
    this.boost = {};
    this.emit({type: 'slip', boosts: {}});
};

/**
 * Update: boost curves near a trail, by moving them a bit further along their heading
 *
 * @param {Number} step
 */
ExperimentSlipstream.prototype.update = function(step)
{
    var changed = false,
        boosts  = {},
        avatar, near, boost, old, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (!avatar.alive) {
            if (this.boost[avatar.id]) { delete this.boost[avatar.id]; changed = true; }
            continue;
        }

        near  = this.isNearTrail(avatar);
        old   = this.boost[avatar.id] || 0;
        boost = Math.max(0, Math.min(this.maxBoost, old + (near ? 1 : -1.5) * this.ramp * step));

        if (boost > 0) {
            this.boost[avatar.id] = boost;
            avatar.setPosition(avatar.x + avatar.velocityX * step * boost, avatar.y + avatar.velocityY * step * boost);
            boosts[avatar.id] = Math.round(boost * 100) / 100;
        } else {
            delete this.boost[avatar.id];
        }

        if ((old > 0.05) !== (boost > 0.05)) {
            changed = true;
        }
    }

    if (changed) {
        this.emit({type: 'slip', boosts: boosts});
    }
};

/**
 * Is there a trail near the head (not counting the curve's own fresh trail)?
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
ExperimentSlipstream.prototype.isNearTrail = function(avatar)
{
    // A probe that looks like one of the curve's own trail points, so the trail
    // just behind the head (the last ownSkip points) doesn't count
    var probe = Object.create(AvatarBody.prototype);

    probe.x       = avatar.x;
    probe.y       = avatar.y;
    probe.radius  = avatar.radius + this.reach;
    probe.data    = avatar;
    probe.islands = null;
    probe.num     = avatar.bodyCount - this.ownSkip + (avatar.trailLatency || 0);

    return this.game.world.getBody(probe) ? true : false;
};

/**
 * Own trail points right behind the head that don't count
 *
 * @type {Number}
 */
ExperimentSlipstream.prototype.ownSkip = 30;
