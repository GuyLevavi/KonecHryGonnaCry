/**
 * Airdrops: at each storm phase (Battle Royale, Closing Walls) a target shows up inside the next safe zone,
 * and a strong pickup lands there 3 seconds later. It pulls players towards each other.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentAirdrops(manager)
{
    Experiment.call(this, manager);

    this.drops  = [];
    this.dropId = 0;
}

ExperimentAirdrops.prototype = Object.create(Experiment.prototype);
ExperimentAirdrops.prototype.constructor = ExperimentAirdrops;

ExperimentAirdrops.prototype.name = 'airdrops';

/**
 * Time between the target and the landing (ms)
 *
 * @type {Number}
 */
ExperimentAirdrops.prototype.delay = 3000;

/**
 * New round
 */
ExperimentAirdrops.prototype.onRoundNew = function()
{
    this.drops.length = 0;
};

/**
 * New storm phase: mark a drop inside the next circle
 *
 * @param {Zone} zone
 */
ExperimentAirdrops.prototype.onZonePhase = function(zone)
{
    if (!(zone.nextRadius > 4)) { return; }

    var angle    = Math.random() * Math.PI * 2,
        distance = Math.random() * zone.nextRadius * 0.5,
        size     = this.game.world.size,
        margin   = 6,
        drop     = {
            id: ++this.dropId,
            x: Math.min(size - margin, Math.max(margin, zone.nextX + Math.cos(angle) * distance)),
            y: Math.min(size - margin, Math.max(margin, zone.nextY + Math.sin(angle) * distance)),
            time: this.delay
        };

    this.drops.push(drop);
    this.emit({type: 'airdrop', id: drop.id, x: this.round(drop.x), y: this.round(drop.y), delay: this.delay});
};

/**
 * Count down and land
 *
 * @param {Number} step
 */
ExperimentAirdrops.prototype.update = function(step)
{
    for (var drop, i = this.drops.length - 1; i >= 0; i--) {
        drop = this.drops[i];
        drop.time -= step;

        if (drop.time <= 0) {
            this.drops.splice(i, 1);
            this.land(drop);
        }
    }
};

/**
 * Land a drop: the AK-47 when it's on (half the time), otherwise a Master power-up
 *
 * @param {Object} drop
 */
ExperimentAirdrops.prototype.land = function(drop)
{
    var guns = this.manager.get('ak47');

    this.emit({type: 'airdrop:land', id: drop.id});
    this.game.blast(drop.x, drop.y, 3);

    if (guns && Math.random() < 0.5) {
        this.manager.spawnPickup(guns, [drop.x, drop.y]);
    } else {
        this.game.bonusManager.add(new BonusSelfMaster(drop.x, drop.y));
    }
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentAirdrops.prototype.getState = function()
{
    var events = [];

    for (var i = 0; i < this.drops.length; i++) {
        events.push({type: 'airdrop', id: this.drops[i].id, x: this.round(this.drops[i].x), y: this.round(this.drops[i].y), delay: Math.round(this.drops[i].time)});
    }

    return events;
};
