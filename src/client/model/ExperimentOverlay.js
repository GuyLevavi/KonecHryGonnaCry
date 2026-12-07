/**
 * Experiment overlay: draws the experimental options (portals, pickups, bullets,
 * time echoes, jumps, quantum branches). It draws on the game overlay canvas, right after the
 * game mode overlay, and draws echo trails on the background like real trails.
 *
 * @param {Game} game
 */
function ExperimentOverlay(game)
{
    this.game    = game;
    this.portals = {};
    this.pickups = {};
    this.bullets = {};
    this.echoes  = {};
    this.branches = {};
    this.guns    = {};
    this.jumps   = {};
    this.left    = {};
    this.flashes = [];
    this.jumpsPerRound = 0;
    this.echoWarnAt    = null;
}

/**
 * Clear everything (new round)
 */
ExperimentOverlay.prototype.clear = function()
{
    this.portals = {};
    this.pickups = {};
    this.bullets = {};
    this.echoes  = {};
    this.branches = {};
    this.guns    = {};
    this.jumps   = {};
    this.left    = {};
    this.flashes.length = 0;
    this.echoWarnAt     = null;
};

/**
 * Event from the server
 *
 * @param {Object} data
 */
ExperimentOverlay.prototype.onEvent = function(data)
{
    var now = Date.now(), echo, avatar, branch;

    switch (data.type) {
        case 'reset':
            this.clear();
            break;

        case 'portal':
            this.portals[data.id] = {a: data.a, b: data.b, colors: data.colors, radius: data.radius, end: data.life > 0 ? now + data.life : 0, at: now};
            break;

        case 'portal:close':
            delete this.portals[data.id];
            break;

        case 'portal:use':
            avatar = this.game.avatars.getById(data.avatar);
            if (avatar) {
                this.flashes.push({x: avatar.x, y: avatar.y, color: avatar.color, at: now});
            }
            break;

        case 'pickup':
            this.pickups[data.id] = {kind: data.kind, x: data.x, y: data.y, at: now};
            break;

        case 'pickup:clear':
            delete this.pickups[data.id];
            break;

        case 'gun':
            if (data.time > 0) {
                this.guns[data.avatar] = now + data.time;
            } else {
                delete this.guns[data.avatar];
            }
            break;

        case 'shot':
            this.bullets[data.id] = {x: data.x, y: data.y, angle: data.angle, speed: data.speed, at: now, end: now + data.life, owner: data.owner};
            break;

        case 'bullet:end':
            delete this.bullets[data.id];
            if (data.hit !== 'range') {
                this.flashes.push({x: data.x, y: data.y, color: '#ffe066', at: now, small: true});
            }
            break;

        case 'echo:warn':
            this.echoWarnAt = now + data.delay;
            break;

        case 'echo':
            avatar = this.game.avatars.getById(data.owner);
            this.echoes[data.id] = {owner: data.owner, color: avatar ? avatar.color : '#ffffff', width: avatar ? avatar.width : 1.2, x: data.x, y: data.y, last: null, at: now};
            this.echoWarnAt = null;
            break;

        case 'echo:p':
            echo = this.echoes[data.id];
            if (echo) {
                if (data.p && echo.last) {
                    this.drawEchoTrail(echo, echo.last, [data.x, data.y]);
                }
                echo.last = data.p ? [data.x, data.y] : null;
                echo.x    = data.x;
                echo.y    = data.y;
            }
            break;

        case 'echo:end':
            delete this.echoes[data.id];
            break;

        case 'jumps':
            this.jumpsPerRound = data.jumps;
            break;

        case 'q:split':
            avatar = this.game.avatars.getById(data.owner);
            this.branches[data.id] = {owner: data.owner, color: avatar ? avatar.color : '#ffffff', width: avatar ? avatar.width : 1.2, x: data.x, y: data.y, last: null, at: now, end: now + data.time, warnAt: null};
            this.flashes.push({x: data.x, y: data.y, color: this.quantumColor, at: now});
            break;

        case 'q:p':
            branch = this.branches[data.id];
            if (branch) {
                if (data.p && branch.last) {
                    this.drawBranchTrail(branch, branch.last, [data.x, data.y]);
                }
                branch.last = data.p ? [data.x, data.y] : null;
                branch.x    = data.x;
                branch.y    = data.y;
            }
            break;

        case 'q:time':
            branch = this.branches[data.id];
            if (branch) {
                branch.end    = now + data.time;
                branch.warnAt = null;
            }
            break;

        case 'q:warn':
            branch = this.branches[data.id];
            if (branch) {
                branch.warnAt = now;
                branch.end    = now + data.delay;
            }
            break;

        case 'q:end':
            branch = this.branches[data.id];
            delete this.branches[data.id];
            if (data.why === 'save' || data.why === 'collapse:branch') {
                this.flashes.push({x: data.x, y: data.y, color: this.quantumColor, at: now});
            } else if (data.why === 'collapse:stay' || data.why === 'crash') {
                this.flashes.push({x: data.x, y: data.y, color: branch ? branch.color : this.quantumColor, at: now, small: true});
            }
            break;

        case 'jump':
            this.left[data.avatar] = data.left;
            if (data.duration > 0) {
                this.jumps[data.avatar] = {at: now, duration: data.duration};
            }
            break;
    }
};

/**
 * Draw an echo trail segment on the background, like a real trail
 *
 * @param {Object} echo
 * @param {Array} from
 * @param {Array} to
 */
ExperimentOverlay.prototype.drawEchoTrail = function(echo, from, to)
{
    var background = this.game.background,
        ctx        = background.context;

    // Lighter than a real trail, with a thin white core, so echo trails read as echoes
    ctx.save();
    ctx.globalAlpha = 0.6;
    background.drawLineScaled([from, to], echo.width, echo.color, 'round');
    ctx.globalAlpha = 0.45;
    background.drawLineScaled([from, to], echo.width * 0.3, '#ffffff', 'round');
    ctx.restore();
};

/**
 * Colour of everything quantum
 *
 * @type {String}
 */
ExperimentOverlay.prototype.quantumColor = '#b18cff';

/**
 * Draw a quantum branch trail segment on the background: the owner's colour with a violet core
 *
 * @param {Object} branch
 * @param {Array} from
 * @param {Array} to
 */
ExperimentOverlay.prototype.drawBranchTrail = function(branch, from, to)
{
    var background = this.game.background,
        ctx        = background.context;

    ctx.save();
    ctx.globalAlpha = 0.9;
    background.drawLineScaled([from, to], branch.width, branch.color, 'round');
    ctx.globalAlpha = 0.7;
    background.drawLineScaled([from, to], branch.width * 0.3, this.quantumColor, 'round');
    ctx.restore();
};

/**
 * Draw quantum branches: a tether to the owner, the branch head, and the time left
 */
ExperimentOverlay.prototype.drawBranches = function(ctx, scale, now)
{
    var branch, owner, id, r, x, y, ox, oy, left, total, flicker;

    for (id in this.branches) {
        if (!this.branches.hasOwnProperty(id)) { continue; }

        branch = this.branches[id];
        owner  = this.game.avatars.getById(branch.owner);
        r      = Math.max(5, branch.width * scale * 0.6);
        x      = branch.x * scale;
        y      = branch.y * scale;
        total  = Math.max(1, branch.end - branch.at);
        left   = Math.max(0, Math.min(1, (branch.end - now) / total));
        flicker = branch.warnAt ? 0.5 + 0.5 * Math.sin(now / 45) : 1;

        ctx.save();

        // Tether between the two branches of the same curve
        if (owner && owner.alive) {
            ox = owner.x * scale;
            oy = owner.y * scale;
            ctx.globalAlpha = 0.35 * flicker;
            ctx.strokeStyle = this.quantumColor;
            ctx.lineWidth   = 1.5;
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.setLineDash([]);

            if (branch.warnAt) {
                ctx.globalAlpha = flicker;
                ctx.lineWidth   = 2;
                ctx.beginPath();
                ctx.arc(ox, oy, r + 5, 0, Math.PI * 2, false);
                ctx.stroke();
            }
        }

        // Branch head
        ctx.globalAlpha = flicker;
        ctx.fillStyle   = branch.color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2, false);
        ctx.fill();

        // Ring that empties as the superposition runs out
        ctx.strokeStyle = this.quantumColor;
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.arc(x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2, false);
        ctx.stroke();

        ctx.restore();
    }
};

/**
 * Superposition pickup icon: two overlapping rings, one solid and one dashed
 */
ExperimentOverlay.prototype.drawQuantumIcon = function(ctx, size, now)
{
    var spread = size * 0.22 * (1 + 0.25 * Math.sin(now / 200));

    ctx.save();
    ctx.lineWidth   = Math.max(2, size * 0.14);
    ctx.strokeStyle = this.quantumColor;
    ctx.beginPath();
    ctx.arc(-spread, 0, size * 0.4, 0, Math.PI * 2, false);
    ctx.stroke();
    ctx.setLineDash([size * 0.15, size * 0.12]);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(spread, 0, size * 0.4, 0, Math.PI * 2, false);
    ctx.stroke();
    ctx.restore();
};

/**
 * Is a curve in the air? Returns the jump progress (0 to 1) or false.
 *
 * @param {Avatar} avatar
 *
 * @return {Number|Boolean}
 */
ExperimentOverlay.prototype.getJump = function(avatar, now)
{
    var jump = this.jumps[avatar.id],
        progress;

    if (!jump) { return false; }

    progress = (now - jump.at) / jump.duration;

    if (progress >= 1 || !avatar.alive) {
        delete this.jumps[avatar.id];
        return false;
    }

    return progress;
};

/**
 * Draw (called right after the game overlay, on the same canvas)
 *
 * @param {Canvas} canvas
 */
ExperimentOverlay.prototype.draw = function(canvas)
{
    if (!canvas) { return; }

    var ctx   = canvas.context,
        scale = canvas.scale,
        now   = Date.now(),
        id;

    for (id in this.portals) {
        if (this.portals.hasOwnProperty(id)) {
            this.drawPortalPair(ctx, scale, now, this.portals[id]);
        }
    }

    for (id in this.pickups) {
        if (this.pickups.hasOwnProperty(id)) {
            this.drawPickup(ctx, scale, now, this.pickups[id]);
        }
    }

    this.drawBullets(ctx, scale, now);
    this.drawEchoes(ctx, scale, now);
    this.drawBranches(ctx, scale, now);
    this.drawAvatars(ctx, scale, now);
    this.drawFlashes(ctx, scale, now);
    this.drawEchoWarning(ctx, canvas.element.width, now);
};

/**
 * Draw a portal pair
 */
ExperimentOverlay.prototype.drawPortalPair = function(ctx, scale, now, pair)
{
    var fading = pair.end ? Math.max(0, Math.min(1, (pair.end - now) / 2000)) : 1,
        blink  = pair.end && pair.end - now < 2000 ? 0.5 + 0.5 * Math.sin(now / 60) : 1,
        alpha  = Math.max(0.25, fading * blink),
        open   = Math.min(1, (now - pair.at) / 300);

    this.drawPortal(ctx, scale, now, pair.a, pair.radius * open, pair.colors[0], alpha, 1);
    this.drawPortal(ctx, scale, now, pair.b, pair.radius * open, pair.colors[1], alpha, -1);
};

/**
 * Draw one portal: a glowing swirl
 */
ExperimentOverlay.prototype.drawPortal = function(ctx, scale, now, position, radius, color, alpha, spin)
{
    var x    = position[0] * scale,
        y    = position[1] * scale,
        r    = Math.max(radius * scale, 4),
        turn = spin * now / 400,
        glow, i;

    ctx.save();
    ctx.globalAlpha = alpha;

    glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.6);
    glow.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
    glow.addColorStop(0.55, color);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.6, 0, Math.PI * 2, false);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth   = Math.max(2, r * 0.14);

    for (i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x, y, r * (0.45 + i * 0.25), turn + i * 2.1, turn + i * 2.1 + 2.2, false);
        ctx.stroke();
    }

    ctx.restore();
};

/**
 * Draw a pickup
 */
ExperimentOverlay.prototype.drawPickup = function(ctx, scale, now, pickup)
{
    var x     = pickup.x * scale,
        y     = pickup.y * scale,
        size  = Math.max(14, 2.4 * scale),
        bob   = Math.sin(now / 250) * size * 0.08,
        pop   = Math.min(1, (now - pickup.at) / 250);

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(pop, pop);

    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2, false);
    ctx.fillStyle   = 'rgba(20, 20, 20, 0.85)';
    ctx.fill();
    ctx.lineWidth   = 2;
    ctx.strokeStyle = pickup.kind === 'ak47' ? '#ffcf3d' : (pickup.kind === 'quantum' ? this.quantumColor : '#3fa9ff');
    ctx.stroke();

    if (pickup.kind === 'ak47') {
        this.drawGunIcon(ctx, size);
    } else if (pickup.kind === 'quantum') {
        this.drawQuantumIcon(ctx, size, now);
    } else {
        this.drawPortalGunIcon(ctx, size);
    }

    ctx.restore();
};

/**
 * A tiny AK-47 silhouette
 */
ExperimentOverlay.prototype.drawGunIcon = function(ctx, size)
{
    var u = size / 10;

    ctx.save();
    ctx.rotate(-0.25);
    ctx.fillStyle = '#d9a441';
    // Stock
    ctx.beginPath();
    ctx.moveTo(-8 * u, -1 * u);
    ctx.lineTo(-4 * u, -1.5 * u);
    ctx.lineTo(-4 * u, 1 * u);
    ctx.lineTo(-8 * u, 2.5 * u);
    ctx.closePath();
    ctx.fill();
    // Body and barrel
    ctx.fillStyle = '#cfcfcf';
    ctx.fillRect(-4 * u, -1.6 * u, 7 * u, 2.4 * u);
    ctx.fillRect(3 * u, -1.1 * u, 5.5 * u, 0.9 * u);
    // Banana magazine
    ctx.beginPath();
    ctx.moveTo(-0.5 * u, 0.8 * u);
    ctx.quadraticCurveTo(0.5 * u, 3.5 * u, 2.5 * u, 4.5 * u);
    ctx.lineTo(3.3 * u, 3.4 * u);
    ctx.quadraticCurveTo(1.8 * u, 2.6 * u, 1.5 * u, 0.8 * u);
    ctx.closePath();
    ctx.fill();
    // Grip
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(-3.5 * u, 0.8 * u, 1.3 * u, 2.6 * u);
    ctx.restore();
};

/**
 * Portal Gun icon: two linked rings
 */
ExperimentOverlay.prototype.drawPortalGunIcon = function(ctx, size)
{
    ctx.save();
    ctx.lineWidth = Math.max(2, size * 0.16);
    ctx.strokeStyle = '#2f9bff';
    ctx.beginPath();
    ctx.ellipse(-size * 0.3, 0, size * 0.28, size * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ff8a1f';
    ctx.beginPath();
    ctx.ellipse(size * 0.3, 0, size * 0.28, size * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
};

/**
 * Draw bullets, moved locally between server updates
 */
ExperimentOverlay.prototype.drawBullets = function(ctx, scale, now)
{
    var bullet, age, x, y, id, tail;

    ctx.save();
    ctx.lineCap = 'round';

    for (id in this.bullets) {
        if (!this.bullets.hasOwnProperty(id)) { continue; }

        bullet = this.bullets[id];

        if (now > bullet.end + 100) {
            delete this.bullets[id];
            continue;
        }

        age  = this.game.frame ? now - bullet.at : 0;
        x    = (bullet.x + Math.cos(bullet.angle) * bullet.speed * age) * scale;
        y    = (bullet.y + Math.sin(bullet.angle) * bullet.speed * age) * scale;
        tail = Math.min(age * bullet.speed, 2.5) * scale;

        ctx.strokeStyle = 'rgba(255, 224, 102, 0.9)';
        ctx.lineWidth   = Math.max(2, 0.5 * scale);
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(bullet.angle) * tail, y - Math.sin(bullet.angle) * tail);
        ctx.lineTo(x, y);
        ctx.stroke();
    }

    ctx.restore();
};

/**
 * Draw echo heads: a ghost of the owner's color
 */
ExperimentOverlay.prototype.drawEchoes = function(ctx, scale, now)
{
    var echo, id, r;

    ctx.save();

    for (id in this.echoes) {
        if (!this.echoes.hasOwnProperty(id)) { continue; }

        echo = this.echoes[id];
        r    = Math.max(5, echo.width * scale * 0.9);

        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(now / 90);
        ctx.fillStyle   = echo.color;
        ctx.beginPath();
        ctx.arc(echo.x * scale, echo.y * scale, r, 0, Math.PI * 2, false);
        ctx.fill();

        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth   = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(echo.x * scale, echo.y * scale, r + 4, 0, Math.PI * 2, false);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    ctx.restore();
};

/**
 * Draw effects on curves: jump shadow and lift, gun muzzle, jumps left
 */
ExperimentOverlay.prototype.drawAvatars = function(ctx, scale, now)
{
    var avatar, jump, height, x, y, r, i, left;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (!avatar.alive || !avatar.present) { continue; }

        x    = avatar.x * scale;
        y    = avatar.y * scale;
        r    = Math.max(4, avatar.radius * scale);
        jump = this.getJump(avatar, now);

        ctx.save();

        if (jump !== false) {
            height = Math.sin(jump * Math.PI);

            // Shadow on the ground, and the curve lifted up and bigger
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.beginPath();
            ctx.ellipse(x, y + r * 0.6, r * (1.2 + height * 0.6), r * (0.6 + height * 0.3), 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle   = avatar.color;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth   = 2;
            ctx.beginPath();
            ctx.arc(x, y - height * r * 4, r * (1 + height * 1.2), 0, Math.PI * 2, false);
            ctx.fill();
            ctx.stroke();
        }

        if (this.guns[avatar.id] && this.guns[avatar.id] > now) {
            ctx.strokeStyle = (Math.floor(now / 60) % 2) ? '#ffe066' : '#ff8a1f';
            ctx.lineWidth   = 2;
            ctx.beginPath();
            ctx.arc(x, y, r + 6, 0, Math.PI * 2, false);
            ctx.stroke();
            ctx.font         = 'bold 11px Lato, sans-serif';
            ctx.textAlign    = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillStyle    = '#ffe066';
            ctx.fillText('AK ' + ((this.guns[avatar.id] - now) / 1000).toFixed(1), x, y - r - 8);
        }

        if (avatar.local && this.jumpsPerRound > 0) {
            left = typeof(this.left[avatar.id]) === 'number' ? this.left[avatar.id] : this.jumpsPerRound;
            this.drawJumpPips(ctx, x, y + r + 9, left);
        }

        ctx.restore();
    }
};

/**
 * Little dots under local curves: jumps left
 */
ExperimentOverlay.prototype.drawJumpPips = function(ctx, x, y, left)
{
    var total = this.jumpsPerRound,
        start = x - (total - 1) * 4,
        i;

    for (i = 0; i < total; i++) {
        ctx.beginPath();
        ctx.arc(start + i * 8, y, 2.5, 0, Math.PI * 2, false);
        ctx.fillStyle = i < left ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.15)';
        ctx.fill();
    }
};

/**
 * Short flashes: portal use, bullet hits
 */
ExperimentOverlay.prototype.drawFlashes = function(ctx, scale, now)
{
    var flash, progress, i;

    for (i = this.flashes.length - 1; i >= 0; i--) {
        flash    = this.flashes[i];
        progress = (now - flash.at) / (flash.small ? 200 : 400);

        if (progress >= 1) {
            this.flashes.splice(i, 1);
            continue;
        }

        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = flash.color;
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.arc(flash.x * scale, flash.y * scale, (flash.small ? 1 : 3) * scale * (0.5 + progress), 0, Math.PI * 2, false);
        ctx.stroke();
        ctx.restore();
    }
};

/**
 * Countdown before the timelines split
 */
ExperimentOverlay.prototype.drawEchoWarning = function(ctx, width, now)
{
    if (!this.echoWarnAt || this.echoWarnAt < now) { return; }

    ctx.save();
    ctx.font         = 'bold ' + Math.round(width / 16) + 'px Lato, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle    = 'rgba(190, 160, 255, ' + (0.55 + 0.35 * Math.sin(now / 70)) + ')';
    ctx.fillText('Timelines split in ' + ((this.echoWarnAt - now) / 1000).toFixed(1), width / 2, width * 0.08);
    ctx.restore();
};
