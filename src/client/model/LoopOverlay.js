/**
 * Loop Royale overlay: the loop clock, past selves with their loop number,
 * and paradox flashes. Past trails are drawn on the background like real trails.
 *
 * @param {Game} game
 */
function LoopOverlay(game)
{
    this.game    = game;
    this.state   = null;
    this.selves  = {};
    this.flashes = [];
}

/**
 * Colour of everything time-related
 *
 * @type {String}
 */
LoopOverlay.prototype.color = '#7fe3ff';

/**
 * Reset (new round)
 */
LoopOverlay.prototype.clear = function()
{
    this.state  = null;
    this.selves = {};
    this.flashes.length = 0;
};

/**
 * Is there anything to draw?
 *
 * @return {Boolean}
 */
LoopOverlay.prototype.isActive = function()
{
    return this.state !== null;
};

/**
 * Event from the server
 *
 * @param {Object} data
 */
LoopOverlay.prototype.onEvent = function(data)
{
    var now = Date.now(), self, avatar;

    switch (data.type) {
        case 'loop':
            if (data.freeze > 0 && (!this.state || this.state.loop !== data.loop)) {
                this.startLoop();
            }
            this.state = {loop: data.loop, loops: data.loops, length: data.length, time: data.time, freeze: data.freeze, at: now};
            break;

        case 'loop:self':
            avatar = this.game.avatars.getById(data.owner);
            this.selves[data.id] = {
                owner: data.owner,
                gen: data.gen,
                color: avatar ? avatar.color : '#ffffff',
                width: avatar ? avatar.width : 1.2,
                x: data.x,
                y: data.y,
                last: null
            };
            break;

        case 'loop:p':
            self = this.selves[data.id];
            if (self) {
                if (data.p && self.last) {
                    this.drawTrail(self, self.last, [data.x, data.y]);
                }
                self.last = data.p ? [data.x, data.y] : null;
                self.x    = data.x;
                self.y    = data.y;
            }
            break;

        case 'loop:end':
            self = this.selves[data.id];
            delete this.selves[data.id];
            if (data.why === 'paradox' || data.why === 'fate') {
                this.flashes.push({x: data.x, y: data.y, color: self ? self.color : this.color, at: now, paradox: data.why === 'paradox'});
            }
            break;
    }
};

/**
 * A new loop: everyone comes back to life, the past restarts
 */
LoopOverlay.prototype.startLoop = function()
{
    var avatar, i;

    this.selves = {};

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (avatar.present) {
            avatar.clear();
            // Drop trail points still waiting to be drawn, so nothing from the last loop comes back
            BaseTrail.prototype.clear.call(avatar.trail);
            avatar.changed = true;
        }
    }

    this.game.clearTrails();
};

/**
 * Draw a past trail segment: the owner's colour, a bit see-through, with a thin cyan core
 */
LoopOverlay.prototype.drawTrail = function(self, from, to)
{
    var background = this.game.background,
        ctx        = background.context;

    ctx.save();
    ctx.globalAlpha = 0.75;
    background.drawLineScaled([from, to], self.width, self.color, this.game.og ? 'square' : 'round');
    ctx.globalAlpha = 0.85;
    background.drawLineScaled([from, to], self.width * 0.3, this.color, 'round');
    ctx.restore();
};

/**
 * Draw
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Number} scale
 * @param {Number} width
 * @param {Number} now
 */
LoopOverlay.prototype.draw = function(ctx, scale, width, now)
{
    if (!this.state) { return; }

    this.drawSelves(ctx, scale, now);
    this.drawFlashes(ctx, scale, width, now);
    this.drawClock(ctx, width, now);
};

/**
 * Past selves: a ghost head with its loop number
 */
LoopOverlay.prototype.drawSelves = function(ctx, scale, now)
{
    var self, id, x, y, r;

    ctx.save();
    ctx.font         = 'bold ' + Math.max(11, Math.round(scale * 2.2)) + 'px Lato, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'bottom';

    for (id in this.selves) {
        if (!this.selves.hasOwnProperty(id)) { continue; }

        self = this.selves[id];
        x    = self.x * scale;
        y    = self.y * scale;
        r    = Math.max(4, self.width * scale * 0.55);

        ctx.globalAlpha = 0.85;
        ctx.fillStyle   = self.color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2, false);
        ctx.fill();

        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = this.color;
        ctx.lineWidth   = 1.5;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(x, y, r + 4, 0, Math.PI * 2, false);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = this.color;
        ctx.fillText(String(self.gen), x, y - r - 5);
    }

    ctx.restore();
};

/**
 * Paradox (crash of a past self) and fate (it died here last time) flashes
 */
LoopOverlay.prototype.drawFlashes = function(ctx, scale, width, now)
{
    var flash, progress, i;

    for (i = this.flashes.length - 1; i >= 0; i--) {
        flash    = this.flashes[i];
        progress = (now - flash.at) / (flash.paradox ? 900 : 400);

        if (progress >= 1) {
            this.flashes.splice(i, 1);
            continue;
        }

        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = flash.paradox ? this.color : flash.color;
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.arc(flash.x * scale, flash.y * scale, scale * (1 + progress * 3), 0, Math.PI * 2, false);
        ctx.stroke();

        if (flash.paradox) {
            ctx.font         = 'bold ' + Math.max(12, Math.round(width / 50)) + 'px Lato, sans-serif';
            ctx.textAlign    = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillStyle    = this.color;
            ctx.fillText('PARADOX', flash.x * scale, flash.y * scale - scale * 2 - progress * 12);
        }

        ctx.restore();
    }
};

/**
 * Loop clock: "LOOP 2/3" and a bar that empties, and a big banner during the freeze
 */
LoopOverlay.prototype.drawClock = function(ctx, width, now)
{
    var state   = this.state,
        elapsed = this.game.frame ? now - state.at : 0,
        freeze  = Math.max(0, state.freeze - elapsed),
        time    = state.freeze > 0 ? Math.max(0, elapsed - state.freeze) : state.time + elapsed,
        left    = Math.max(0, Math.min(1, 1 - time / state.length)),
        barW    = width * 0.3,
        barX    = (width - barW) / 2,
        barY    = width * 0.035,
        seconds = Math.ceil(left * state.length / 1000),
        warn    = seconds <= 3 && state.freeze <= elapsed && this.game.frame;

    ctx.save();

    ctx.font         = 'bold ' + Math.round(width / 45) + 'px Lato, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle    = this.color;
    ctx.fillText('LOOP ' + state.loop + '/' + state.loops + '  ' + seconds + 's', width / 2, barY - 4);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(barX, barY, barW, 5);
    ctx.fillStyle = warn ? 'rgba(255, 80, 120, ' + (0.6 + 0.4 * Math.sin(now / 60)) + ')' : this.color;
    ctx.fillRect(barX, barY, barW * left, 5);

    if (freeze > 0) {
        ctx.textBaseline = 'middle';
        ctx.font         = 'bold ' + Math.round(width / 12) + 'px Lato, sans-serif';
        ctx.fillStyle    = 'rgba(127, 227, 255, ' + (0.6 + 0.3 * Math.sin(now / 90)) + ')';
        ctx.fillText('LOOP ' + state.loop, width / 2, width * 0.42);
        ctx.font      = Math.round(width / 36) + 'px Lato, sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillText('Your past ' + (state.loop > 2 ? 'selves replay' : 'self replays') + '. Change the past.', width / 2, width * 0.5);
    }

    ctx.restore();
};
