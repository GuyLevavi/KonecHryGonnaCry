/**
 * Game overlay: draws everything the game modes add on top of the map
 * (safe zone, hot potato, black hole, swap warnings, blasts).
 *
 * It is cleared and redrawn every frame.
 *
 * @param {Game} game
 */
function GameOverlay(game)
{
    this.game    = game;
    this.canvas  = null;
    this.ghostCanvas = null;
    this.zone    = null;
    this.potato  = null;
    this.hole    = null;
    this.swapAt  = null;
    this.swapped = null;
    this.swapPlan = null;
    this.redeploys = {};
    this.blasts  = [];
    this.loop    = new LoopOverlay(game);
}

/**
 * Accent color
 *
 * @type {String}
 */
GameOverlay.prototype.accent = '#ff2d6f';

/**
 * Load DOM
 */
GameOverlay.prototype.loadDOM = function()
{
    this.canvas = new Canvas(0, 0, document.getElementById('overlay'));
    this.ghostCanvas = new Canvas(0, 0, document.getElementById('ghost'));
};

/**
 * Set dimension
 *
 * @param {Number} width
 * @param {Number} scale
 */
GameOverlay.prototype.setDimension = function(width, scale)
{
    if (this.canvas) {
        this.canvas.setDimension(width, width, scale);
    }

    if (this.ghostCanvas) {
        this.ghostCanvas.setDimension(width, width, scale);
    }
};

/**
 * Reset for a new round
 */
GameOverlay.prototype.clear = function()
{
    this.zone    = null;
    this.potato  = null;
    this.swapAt  = null;
    this.swapped = null;
    this.hole    = null;
    this.roulette = null;
    this.swapPlan = null;
    this.redeploys = {};
    this.blasts.length = 0;
    this.loop.clear();
};

/**
 * Set zone
 *
 * @param {Object|null} data
 */
GameOverlay.prototype.setZone = function(data)
{
    this.zone = data ? Zone.unserialize(data) : null;
};

/**
 * On game mode event
 *
 * @param {Object} data
 */
GameOverlay.prototype.onMode = function(data)
{
    var now = Date.now();

    if (data.type.indexOf('loop') === 0) {
        this.loop.onEvent(data);
        return;
    }

    switch (data.type) {
        case 'potato':
            this.potato = data.holder !== null ? {holder: data.holder, target: data.target || null, end: now + data.fuse} : null;
            break;

        case 'hole':
            this.hole = {x: data.x, y: data.y, z: data.z, radius: data.radius, growth: data.growth, maxRadius: data.maxRadius, at: now};
            break;

        case 'roulette':
            this.roulette = {name: data.name, at: now};
            break;

        case 'swap':
            if (data.delay > 0) {
                this.swapAt   = now + data.delay;
                this.swapPlan = data.plan || null;
            } else {
                this.swapAt   = null;
                this.swapPlan = null;
                this.swapped  = now;
            }
            break;

        case 'redeploy':
            this.onRedeploy(data, now);
            break;
    }
};

/**
 * A curve is coming back (Battle Royale redeploy)
 *
 * @param {Object} data
 * @param {Number} now
 */
GameOverlay.prototype.onRedeploy = function(data, now)
{
    var avatar = this.game.avatars.getById(data.avatar);

    if (!avatar) { return; }

    if (data.delay > 0) {
        this.redeploys[avatar.id] = {avatar: avatar, at: now + data.delay, back: null};
        return;
    }

    avatar.alive   = true;
    avatar.changed = true;
    avatar.trail.clear();
    avatar.setPosition(data.x, data.y, data.z);
    avatar.setAngle(data.angle);
    this.redeploys[avatar.id] = {avatar: avatar, at: null, back: now};
};

/**
 * On blast
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
GameOverlay.prototype.addBlast = function(x, y, radius, og)
{
    this.blasts.push({x: x, y: y, radius: radius, at: Date.now(), og: og ? true : false});
};

/**
 * Current black hole radius
 *
 * @return {Number}
 */
GameOverlay.prototype.getHoleRadius = function()
{
    var hole = this.hole;

    if (!hole) { return 0; }

    return Math.min(hole.maxRadius, hole.radius + (this.game.frame ? hole.growth * (Date.now() - hole.at) : 0));
};

/**
 * Draw everything
 *
 * @param {Number} step
 */
GameOverlay.prototype.draw = function(step)
{
    if (!this.canvas) { return; }

    var ctx   = this.canvas.context,
        scale = this.canvas.scale,
        now   = Date.now();

    this.canvas.clear();

    if (this.zone) {
        if (this.game.frame && step) {
            this.zone.update(step);
        }

        if (this.zone.done) {
            this.zone = null;
        } else if (!this.game.planetView) {
            this.drawZone(ctx, scale);
        }
    }

    // On a planet the 3D view draws the zone, hole, bomb and blasts itself
    if (!this.game.planetView) {
        if (this.hole) {
            this.drawHole(ctx, scale);
        }

        if (this.potato) {
            this.drawPotato(ctx, scale, now);
        }

        this.drawBlasts(ctx, scale, now);
    }

    // The swap plan arrows and redeploy markers are flat drawings
    if (!this.game.planetView) {
        this.drawSwapPlan(ctx, scale, now);
    }
    this.drawSwap(ctx, now);
    this.drawRedeploys(ctx, scale, now);
    this.drawRoulette(ctx, now);
    this.loop.draw(ctx, scale, this.canvas.element.width, now);
};

/**
 * Roulette: show which mode this round plays
 */
GameOverlay.prototype.drawRoulette = function(ctx, now)
{
    if (!this.roulette) { return; }

    var width = this.canvas.element.width,
        age   = now - this.roulette.at,
        alpha = age < 2500 ? 1 : 1 - (age - 2500) / 800;

    if (alpha <= 0) {
        this.roulette = null;
        return;
    }

    ctx.save();
    ctx.globalAlpha  = Math.max(0, Math.min(1, alpha));
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle    = this.game.og ? '#ffff00' : '#ffffff';
    ctx.font         = (this.game.og ? 'bold ' + Math.round(width / 30) + 'px "Courier New", monospace' : '300 ' + Math.round(width / 30) + 'px Lato, sans-serif');
    ctx.fillText('ROULETTE', width / 2, width * 0.3);
    ctx.font         = (this.game.og ? 'bold ' + Math.round(width / 14) + 'px "Courier New", monospace' : 'bold ' + Math.round(width / 14) + 'px Lato, sans-serif');
    ctx.fillStyle    = this.game.og ? '#ffff00' : this.accent;
    ctx.fillText(this.roulette.name.toUpperCase(), width / 2, width * 0.38);
    ctx.restore();
};

/**
 * Draw the safe zone
 */
GameOverlay.prototype.drawZone = function(ctx, scale)
{
    var zone   = this.zone,
        width  = this.canvas.element.width,
        avatar, seconds, i;

    ctx.save();

    // Storm outside the zone
    ctx.beginPath();
    ctx.rect(0, 0, width, width);
    ctx.arc(zone.x * scale, zone.y * scale, zone.radius * scale, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(255, 45, 111, 0.18)';
    ctx.fill();

    // Zone edge
    ctx.beginPath();
    ctx.arc(zone.x * scale, zone.y * scale, zone.radius * scale, 0, Math.PI * 2, false);
    ctx.lineWidth   = 3;
    ctx.strokeStyle = this.accent;
    ctx.stroke();

    // Next zone
    if (zone.nextRadius < zone.radius - 0.05) {
        ctx.beginPath();
        ctx.setLineDash([8, 8]);
        ctx.arc(zone.nextX * scale, zone.nextY * scale, Math.max(zone.nextRadius, 0.5) * scale, 0, Math.PI * 2, false);
        ctx.lineWidth   = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // Timer
    seconds = Math.ceil(zone.phaseLeft / 1000);
    ctx.font         = 'bold 16px Lato, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle    = 'rgba(255, 255, 255, 0.85)';

    if (zone.phaseLeft > 0) {
        ctx.fillText((zone.shrinking ? 'Zone closing: ' : 'Zone closes in ') + seconds + 's', 12, 10);
    } else {
        ctx.fillText('Final zone', 12, 10);
    }

    // Warn local curves standing in the storm
    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.alive && avatar.local && !zone.contains(avatar.x, avatar.y)) {
            ctx.beginPath();
            ctx.arc(avatar.x * scale, avatar.y * scale, Math.max(10, (avatar.radius + 3) * scale), 0, Math.PI * 2, false);
            ctx.lineWidth   = 3;
            ctx.strokeStyle = (Math.floor(Date.now() / 150) % 2) ? this.accent : '#FFFFFF';
            ctx.stroke();
        }
    }

    ctx.restore();
};

/**
 * Draw the black hole
 */
GameOverlay.prototype.drawHole = function(ctx, scale)
{
    var radius = this.getHoleRadius() * scale,
        x      = this.hole.x * scale,
        y      = this.hole.y * scale,
        spin   = Date.now() / 700,
        glow, i;

    ctx.save();

    glow = ctx.createRadialGradient(x, y, radius, x, y, radius * 3.2);
    glow.addColorStop(0, 'rgba(160, 90, 255, 0.55)');
    glow.addColorStop(1, 'rgba(160, 90, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius * 3.2, 0, Math.PI * 2, false);
    ctx.fill();

    ctx.strokeStyle = 'rgba(220, 190, 255, 0.6)';
    ctx.lineWidth   = 2;

    for (i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x, y, radius * (1.4 + i * 0.5), spin + i * 2, spin + i * 2 + 1.6, false);
        ctx.stroke();
    }

    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2, false);
    ctx.fill();

    ctx.restore();
};

/**
 * Draw the hot potato
 */
GameOverlay.prototype.drawPotato = function(ctx, scale, now)
{
    var avatar = this.game.avatars.getById(this.potato.holder),
        target, left, pulse, x, y;

    if (!avatar || !avatar.alive) { return; }

    target = this.potato.target !== null ? this.game.avatars.getById(this.potato.target) : null;

    left  = Math.max(0, this.potato.end - now);
    pulse = 1 + 0.25 * Math.sin(now / (left < 3000 ? 60 : 150));
    x     = avatar.x * scale;
    y     = avatar.y * scale;

    ctx.save();

    if (target && target.alive) {
        ctx.beginPath();
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -now / 40;
        ctx.moveTo(x, y);
        ctx.lineTo(target.x * scale, target.y * scale);
        ctx.lineWidth   = 2;
        ctx.strokeStyle = left < 3000 ? 'rgba(255, 59, 31, 0.8)' : 'rgba(255, 176, 32, 0.6)';
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(target.x * scale, target.y * scale, Math.max(8, (target.radius + 2) * scale), 0, Math.PI * 2, false);
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, Math.max(9, (avatar.radius + 2.5) * scale) * pulse, 0, Math.PI * 2, false);
    ctx.lineWidth   = 3;
    ctx.strokeStyle = left < 3000 ? '#ff3b1f' : '#ffb020';
    ctx.stroke();

    ctx.font         = 'bold 14px Lato, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle    = '#FFFFFF';
    ctx.fillText('BOMB ' + (left / 1000).toFixed(1), x, y - Math.max(12, (avatar.radius + 4) * scale));
    ctx.restore();
};

/**
 * Draw blast rings
 */
GameOverlay.prototype.drawBlasts = function(ctx, scale, now)
{
    var blast, progress, i;

    for (i = this.blasts.length - 1; i >= 0; i--) {
        blast    = this.blasts[i];
        progress = (now - blast.at) / 500;

        if (progress >= 1) {
            this.blasts.splice(i, 1);
            continue;
        }

        ctx.save();

        if (blast.og || this.game.og) {
            // OG look: a minimal yellow square ring instead of a soft explosion
            var size = Math.round(blast.radius * scale * (0.5 + progress * 0.7));

            ctx.strokeStyle = '#ffff00';
            ctx.globalAlpha = 1 - progress;
            ctx.lineWidth   = Math.max(2, Math.round(scale * 0.6));
            ctx.strokeRect(Math.round(blast.x * scale) - size, Math.round(blast.y * scale) - size, size * 2, size * 2);
        } else {
            ctx.beginPath();
            ctx.arc(blast.x * scale, blast.y * scale, blast.radius * scale * (0.4 + progress * 0.8), 0, Math.PI * 2, false);
            ctx.fillStyle = 'rgba(255, 200, 80, ' + (0.45 * (1 - progress)) + ')';
            ctx.fill();
        }

        ctx.restore();
    }
};

/**
 * Draw who takes which body at the next swap: an arrow from each head to the body it gets,
 * and a ring in the new owner's color around that body
 */
GameOverlay.prototype.drawSwapPlan = function(ctx, scale, now)
{
    if (!this.swapPlan || !this.swapAt || this.swapAt <= now) { return; }

    var pulse  = 0.6 + 0.4 * Math.sin(now / 90),
        locals = this.game.avatars.filter(function () { return this.local; }).count(),
        avatar, body, fromX, fromY, toX, toY, angle, length, ring, i;

    ctx.save();

    for (i = this.swapPlan.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.getById(this.swapPlan[i][0]);
        body   = this.game.avatars.getById(this.swapPlan[i][1]);

        if (!avatar || !body || !avatar.alive || !body.alive) { continue; }

        fromX  = avatar.x * scale;
        fromY  = avatar.y * scale;
        toX    = body.x * scale;
        toY    = body.y * scale;
        angle  = Math.atan2(toY - fromY, toX - fromX);
        ring   = Math.max(10, (body.radius + 3) * scale);
        length = Math.sqrt(Math.pow(toX - fromX, 2) + Math.pow(toY - fromY, 2)) - ring;

        if (length <= 0) { continue; }

        toX = fromX + Math.cos(angle) * length;
        toY = fromY + Math.sin(angle) * length;

        ctx.globalAlpha = pulse;
        ctx.strokeStyle = avatar.color;
        ctx.fillStyle   = avatar.color;
        ctx.lineWidth   = 2;

        ctx.beginPath();
        ctx.setLineDash([4, 6]);
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.moveTo(toX, toY);
        ctx.lineTo(toX - Math.cos(angle - 0.45) * 10, toY - Math.sin(angle - 0.45) * 10);
        ctx.lineTo(toX - Math.cos(angle + 0.45) * 10, toY - Math.sin(angle + 0.45) * 10);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.lineWidth   = avatar.local ? 4 : 2;
        ctx.beginPath();
        ctx.arc(body.x * scale, body.y * scale, ring, 0, Math.PI * 2, false);
        ctx.stroke();

        if (avatar.local) {
            ctx.font         = 'bold 13px Lato, sans-serif';
            ctx.textAlign    = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(locals > 1 ? avatar.name.toUpperCase() : 'YOU', body.x * scale, body.y * scale - ring - 2);
        }
    }

    ctx.restore();
};

/**
 * Draw redeploy countdowns (on the dead curve) and the "back" flash
 */
GameOverlay.prototype.drawRedeploys = function(ctx, scale, now)
{
    var flat = !this.game.planetView,
        line = 0,
        id, entry, avatar, progress, x, y;

    for (id in this.redeploys) {
        if (!this.redeploys.hasOwnProperty(id)) { continue; }

        entry  = this.redeploys[id];
        avatar = entry.avatar;

        // On a planet the curve isn't at a flat spot: list the countdowns at the top instead
        x = flat ? avatar.x * scale : this.canvas.element.width / 2;
        y = flat ? avatar.y * scale : 40 + 18 * line++;

        ctx.save();
        ctx.font         = 'bold 13px Lato, sans-serif';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle    = avatar.color;

        if (entry.at && entry.at > now) {
            ctx.fillText((flat ? '' : avatar.name.toUpperCase() + ' ') + 'BACK IN ' + Math.ceil((entry.at - now) / 1000), x, y - 10);
        } else if (entry.back) {
            progress = (now - entry.back) / 2000;

            if (progress >= 1) {
                delete this.redeploys[id];
            } else {
                ctx.globalAlpha = 1 - progress;
                ctx.strokeStyle = avatar.color;
                ctx.lineWidth   = 3;
                if (flat) {
                    ctx.beginPath();
                    ctx.arc(x, y, Math.max(10, (avatar.radius + 2) * scale) * (1 + progress * 2), 0, Math.PI * 2, false);
                    ctx.stroke();
                }

                ctx.fillText((flat ? '' : avatar.name.toUpperCase() + ' ') + 'REDEPLOY', x, y - 12);
            }
        } else {
            delete this.redeploys[id];
        }

        ctx.restore();
    }
};

/**
 * Draw swap warning and flash
 */
GameOverlay.prototype.drawSwap = function(ctx, now)
{
    var width = this.canvas.element.width,
        flash;

    if (this.swapAt && this.swapAt > now) {
        ctx.save();
        ctx.font         = 'bold ' + Math.round(width / 12) + 'px Lato, sans-serif';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle    = 'rgba(255, 255, 255, ' + (0.5 + 0.4 * Math.sin(now / 80)) + ')';
        ctx.fillText('SWAP in ' + ((this.swapAt - now) / 1000).toFixed(1), width / 2, width / 2);
        ctx.restore();
    }

    if (this.swapped) {
        flash = 1 - (now - this.swapped) / 400;

        if (flash <= 0) {
            this.swapped = null;
        } else {
            ctx.save();
            ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.35 * flash) + ')';
            ctx.fillRect(0, 0, width, width);
            ctx.restore();
        }
    }
};

/**
 * Does the overlay need repainting every frame?
 *
 * @return {Boolean}
 */
GameOverlay.prototype.isAnimated = function()
{
    return this.zone || this.hole || this.potato || this.swapAt || this.swapped || this.roulette || this.blasts.length || Object.keys(this.redeploys).length || this.loop.isActive();
};
