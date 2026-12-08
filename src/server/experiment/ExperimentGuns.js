/**
 * AK-47: grab the gun pickup and your curve fires straight ahead for a few seconds.
 * Bullets punch a hole in the first trail they hit and kill any head they touch.
 *
 * @param {ExperimentManager} manager
 */
function ExperimentGuns(manager)
{
    Experiment.call(this, manager);

    this.armed    = {};
    this.bullets  = [];
    this.bulletId = 0;
}

ExperimentGuns.prototype = Object.create(Experiment.prototype);
ExperimentGuns.prototype.constructor = ExperimentGuns;

ExperimentGuns.prototype.name   = 'ak47';
ExperimentGuns.prototype.pickup = 'ak47';

/**
 * The gun is rarer than other pickups
 *
 * @type {Number}
 */
ExperimentGuns.prototype.pickupWeight = 0.4;

/**
 * Firing time per pickup (ms)
 *
 * @type {Number}
 */
ExperimentGuns.prototype.duration = 4000;

/**
 * Time between shots (ms)
 *
 * @type {Number}
 */
ExperimentGuns.prototype.fireRate = 120;

/**
 * Bullet speed (map units per ms; a curve does 0.016)
 *
 * @type {Number}
 */
ExperimentGuns.prototype.speed = 0.075;

/**
 * Bullet lifetime (ms)
 *
 * @type {Number}
 */
ExperimentGuns.prototype.range = 1600;

/**
 * Bullet radius
 *
 * @type {Number}
 */
ExperimentGuns.prototype.bulletRadius = 0.35;

/**
 * Radius of the hole a bullet punches in a trail
 *
 * @type {Number}
 */
ExperimentGuns.prototype.holeRadius = 1.6;

/**
 * Spread (radians either side)
 *
 * @type {Number}
 */
ExperimentGuns.prototype.spread = 0.07;

/**
 * New round
 */
ExperimentGuns.prototype.onRoundNew = function()
{
    this.armed          = {};
    this.bullets.length = 0;
};

/**
 * Picked up the gun
 *
 * @param {Avatar} avatar
 */
ExperimentGuns.prototype.onPickup = function(avatar)
{
    var current = this.armed[avatar.id];

    this.armed[avatar.id] = {
        avatar: avatar,
        time: (current ? current.time : 0) + this.duration,
        reload: current ? current.reload : 0
    };

    this.emit({type: 'gun', avatar: avatar.id, time: this.armed[avatar.id].time});
};

/**
 * Update
 *
 * @param {Number} step
 */
ExperimentGuns.prototype.update = function(step)
{
    var id, gun;

    for (id in this.armed) {
        if (!this.armed.hasOwnProperty(id)) { continue; }

        gun = this.armed[id];

        if (!gun.avatar.alive) {
            delete this.armed[id];
            this.emit({type: 'gun', avatar: gun.avatar.id, time: 0});
            continue;
        }

        gun.time   -= step;
        gun.reload -= step;

        while (gun.reload <= 0 && gun.time > 0) {
            this.fire(gun.avatar);
            gun.reload += this.fireRate;
        }

        if (gun.time <= 0) {
            delete this.armed[id];
            this.emit({type: 'gun', avatar: gun.avatar.id, time: 0});
        }
    }

    this.updateBullets(step);
};

/**
 * Fire one bullet
 *
 * @param {Avatar} avatar
 *
 * @return {Object}
 */
ExperimentGuns.prototype.fire = function(avatar)
{
    var angle    = avatar.angle + (Math.random() * 2 - 1) * this.spread,
        distance = avatar.radius + this.bulletRadius + 1.4,
        bullet   = {
            id: ++this.bulletId,
            owner: avatar,
            x: avatar.x + Math.cos(avatar.angle) * distance,
            y: avatar.y + Math.sin(avatar.angle) * distance,
            angle: angle,
            age: 0
        };

    this.bullets.push(bullet);
    this.emitBullet('shot', bullet);

    return bullet;
};

/**
 * Move bullets and resolve hits
 *
 * @param {Number} step
 */
ExperimentGuns.prototype.updateBullets = function(step)
{
    var size  = this.game.world.size,
        probe = new Body(0, 0, this.bulletRadius, null),
        substeps, sub, bullet, distance, hit, i, s;

    for (i = this.bullets.length - 1; i >= 0; i--) {
        bullet   = this.bullets[i];
        distance = this.speed * step;
        substeps = Math.max(1, Math.ceil(distance / 0.5));
        sub      = distance / substeps;
        hit      = false;

        bullet.age += step;

        for (s = 0; s < substeps && !hit; s++) {
            bullet.x += Math.cos(bullet.angle) * sub;
            bullet.y += Math.sin(bullet.angle) * sub;

            if (bullet.x < 0 || bullet.y < 0 || bullet.x > size || bullet.y > size) {
                hit = 'wall';
                break;
            }

            if (this.manager.portal(bullet, this.bulletRadius)) {
                this.emitBullet('shot', bullet);
                continue;
            }

            if (this.hitHead(bullet)) {
                hit = 'head';
                break;
            }

            probe.x = bullet.x;
            probe.y = bullet.y;

            if (this.game.world.getBody(probe)) {
                this.game.blast(bullet.x, bullet.y, this.holeRadius);
                hit = 'trail';
            }
        }

        if (!hit && bullet.age >= this.range) {
            hit = 'range';
        }

        if (hit) {
            this.bullets.splice(i, 1);
            this.emit({type: 'bullet:end', id: bullet.id, x: this.round(bullet.x), y: this.round(bullet.y), hit: hit});
        }
    }
};

/**
 * Kill the first head the bullet touches
 *
 * @param {Object} bullet
 *
 * @return {Boolean}
 */
ExperimentGuns.prototype.hitHead = function(bullet)
{
    var avatar, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (!avatar.alive || (avatar === bullet.owner && bullet.age < 400)) { continue; }

        if (this.manager.getDistance(avatar.x, avatar.y, bullet.x, bullet.y) < avatar.radius + this.bulletRadius + 0.25) {
            // Tame by default: bullets only cut trails, unless "Lethal bullets" is on
            if (!this.manager.isOn('ak47kills')) {
                return false;
            }

            if (!avatar.invincible) {
                this.manager.kill(avatar, bullet.owner, 'shot');
            }

            return true;
        }
    }

    return false;
};

/**
 * Tell clients where a bullet is and where it goes
 *
 * @param {String} type
 * @param {Object} bullet
 */
ExperimentGuns.prototype.emitBullet = function(type, bullet)
{
    this.emit({
        type: type,
        id: bullet.id,
        owner: bullet.owner.id,
        x: this.round(bullet.x),
        y: this.round(bullet.y),
        angle: Math.round(bullet.angle * 1000) / 1000,
        speed: this.speed,
        life: Math.max(0, Math.round(this.range - bullet.age))
    });
};

/**
 * State for spectators
 *
 * @return {Array}
 */
ExperimentGuns.prototype.getState = function()
{
    var events = [], id;

    for (id in this.armed) {
        if (this.armed.hasOwnProperty(id)) {
            events.push({type: 'gun', avatar: this.armed[id].avatar.id, time: Math.round(this.armed[id].time)});
        }
    }

    return events;
};
