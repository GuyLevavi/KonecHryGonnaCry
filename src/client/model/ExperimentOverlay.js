/**
 * Extras overlay: draws jumps (the curve in the air and the jumps every curve has left)
 * and the floating "+1" over every survivor when a curve dies.
 * It draws on the game overlay canvas, right after the game mode overlay.
 *
 * @param {Game} game
 */
function ExperimentOverlay(game)
{
    this.game    = game;
    this.jumps   = {};
    this.left    = {};
    this.credits = [];
    this.jumpsPerRound = 0;
}

/**
 * How long a "+1" floats (ms)
 *
 * @type {Number}
 */
ExperimentOverlay.prototype.creditDuration = 1200;

/**
 * Clear everything (new round)
 */
ExperimentOverlay.prototype.clear = function()
{
    this.jumps = {};
    this.left  = {};
    this.credits.length = 0;
};

/**
 * Event from the server
 *
 * @param {Object} data
 */
ExperimentOverlay.prototype.onEvent = function(data)
{
    switch (data.type) {
        case 'reset':
            this.clear();
            break;

        case 'jumps':
            this.jumpsPerRound = data.jumps;
            break;

        case 'jump':
            this.left[data.avatar] = data.left;
            if (data.duration > 0) {
                this.jumps[data.avatar] = {at: Date.now(), duration: data.duration};
            }
            break;

        case 'awards':
            this.game.awards = data.awards;
            break;
    }
};

/**
 * Jumps a curve has left this round, or null when Jump is off
 *
 * @param {Avatar} avatar
 *
 * @return {Number|null}
 */
ExperimentOverlay.prototype.getJumpsLeft = function(avatar)
{
    if (!(this.jumpsPerRound > 0)) { return null; }

    return typeof(this.left[avatar.id]) === 'number' ? this.left[avatar.id] : this.jumpsPerRound;
};

/**
 * A curve scored: float the points over its head
 *
 * @param {Avatar} avatar
 * @param {Number} points
 */
ExperimentOverlay.prototype.addCredit = function(avatar, points)
{
    if (!points) { return; }

    this.credits.push({avatar: avatar.id, text: (points > 0 ? '+' : '') + points, color: avatar.color, at: Date.now()});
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
        now   = Date.now();

    this.drawAvatars(ctx, scale, now);
    this.drawCredits(ctx, scale, now);
};

/**
 * Floating "+1" over the curves that just scored
 */
ExperimentOverlay.prototype.drawCredits = function(ctx, scale, now)
{
    var credit, avatar, progress, i, x, y;

    for (i = this.credits.length - 1; i >= 0; i--) {
        credit   = this.credits[i];
        progress = (now - credit.at) / this.creditDuration;
        avatar   = this.game.avatars.getById(credit.avatar);

        if (progress >= 1 || !avatar) {
            this.credits.splice(i, 1);
            continue;
        }

        x = avatar.x * scale;
        y = avatar.y * scale - 12 - progress * 20;

        ctx.save();
        ctx.globalAlpha  = 1 - progress;
        ctx.font         = 'bold 16px Lato, sans-serif';
        ctx.textAlign    = 'center';
        ctx.fillStyle    = credit.color;
        ctx.strokeStyle  = 'rgba(0, 0, 0, 0.7)';
        ctx.lineWidth    = 3;
        ctx.strokeText(credit.text, x, y);
        ctx.fillText(credit.text, x, y);
        ctx.restore();
    }
};

/**
 * Draw effects on curves: jump shadow and lift, and the jumps every curve has left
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
            ctx.lineWidth   = 1;
            ctx.beginPath();
            ctx.arc(x, y - height * r * 4, r * (1 + height * 1.2), 0, Math.PI * 2, false);
            ctx.fill();
            ctx.stroke();
        }

        left = this.getJumpsLeft(avatar);

        if (left !== null) {
            this.drawJumpPips(ctx, x, y + r + 9, left, avatar.color);
        }

        ctx.restore();
    }
};

/**
 * Little dots under every curve: jumps left
 */
ExperimentOverlay.prototype.drawJumpPips = function(ctx, x, y, left, color)
{
    var total = Math.max(this.jumpsPerRound, left),
        start = x - (total - 1) * 4,
        i;

    // Thin rings: filled while the jump is still there, empty once it is used
    ctx.lineWidth = 1;

    for (i = 0; i < total; i++) {
        ctx.beginPath();
        ctx.arc(start + i * 8, y, 2.5, 0, Math.PI * 2, false);
        if (i < left) {
            ctx.globalAlpha = 0.9;
            ctx.fillStyle   = color;
            ctx.fill();
        }
        ctx.globalAlpha = i < left ? 0.9 : 0.4;
        ctx.strokeStyle = i < left ? '#ffffff' : color;
        ctx.stroke();
    }

    ctx.globalAlpha = 1;
};
