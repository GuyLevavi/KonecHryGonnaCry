/**
 * Avatar
 *
 * @param {Player} player
 */
function Avatar(player)
{
    BaseAvatar.call(this, player);

    this.local        = player.local;
    this.canvas       = new Canvas(100, 100);
    this.arrow        = new Canvas(this.arrowSize, this.arrowSize);
    this.width        = this.radius * 2;
    this.canvasWidth  = this.canvas.element.width;
    this.canvasRadius = this.canvasWidth/2;
    this.clearWidth   = this.canvasWidth;
    this.startX       = 0;
    this.startY       = 0;
    this.clearX       = 0;
    this.clearY       = 0;
    this.ghosts       = [];
    this.og           = false;
    this.elements     = {
        root: null,
        roundScore: null,
        score: null
    };

    if (this.local) {
        this.input = new PlayerInput(this, player.getBinding());
    }

    this.drawArrow();
}

Avatar.prototype = Object.create(BaseAvatar.prototype);
Avatar.prototype.constructor = Avatar;

/**
 * Array width
 *
 * @type {Number}
 */
Avatar.prototype.arrowWidth = 3;

/**
 * Arrow canvas size
 *
 * @type {Number}
 */
Avatar.prototype.arrowSize = 200;

/**
 * Update
 *
 * @param {Number} step
 */
Avatar.prototype.update = function(step)
{
    if (!this.changed && this.alive) {
        this.updateAngle(step);
        this.updatePosition(step);
    }

    var lead = this.og ? this.radius * this.ogHeadLead * this.canvas.scale : 0;

    // In the Flash look the dot sits a little ahead, over the flat end of the line
    this.startX  = this.canvas.round(this.x * this.canvas.scale + Math.cos(this.angle) * lead - this.canvasRadius);
    this.startY  = this.canvas.round(this.y * this.canvas.scale + Math.sin(this.angle) * lead - this.canvasRadius);
    this.changed = false;
};

/**
 * Set position (from server)
 *
 * @param {Number} x
 * @param {Number} y
 */
Avatar.prototype.setPositionFromServer = function(x, y)
{
    BaseAvatar.prototype.setPosition.call(this, x, y);

    this.changed = true;

    if (this.printing) {
        this.addPoint(x, y);
    }
};

/**
 * Set scale
 *
 * @param {Number} scale
 */
Avatar.prototype.setScale = function(scale)
{
    var width = Math.ceil(this.width * (this.og ? this.ogHeadSize : 1) * scale) + 2;
    this.canvas.setDimension(width, width, scale);
    this.changed      = true;
    this.canvasWidth  = this.canvas.element.width;
    this.canvasRadius = this.canvas.element.width/2;
    this.drawHead();
};

/**
 * Set radius
 *
 * @param {Number} radius
 */
Avatar.prototype.setRadius = function(radius)
{
    BaseAvatar.prototype.setRadius.call(this, radius);
    this.updateWidth();
    this.drawHead();
};

/**
 * Set color
 *
 * @param {String} color
 */
Avatar.prototype.setColor = function(color)
{
    BaseAvatar.prototype.setColor.call(this, color);
    this.drawHead();
};

/**
 * Set hidden (Hide bonus): when it wears off, the hidden trail fades back in
 *
 * @param {Boolean} hidden
 */
Avatar.prototype.setHidden = function(hidden)
{
    var now = Date.now();

    if (this.hidden && !hidden) {
        for (var i = this.ghosts.length - 1; i >= 0; i--) {
            if (this.ghosts[i].revealAt === null) {
                this.ghosts[i].revealAt = now;
            }
        }
    }

    BaseAvatar.prototype.setHidden.call(this, hidden);
};

/**
 * Set OG look
 *
 * @param {Boolean} og
 */
Avatar.prototype.setOg = function(og)
{
    this.og = og ? true : false;
    this.setScale(this.canvas.scale);
};

/**
 * Set score
 *
 * @param {Number} score
 */
Avatar.prototype.setScore = function(score)
{
    var diff = score - this.score;

    BaseAvatar.prototype.setScore.call(this, score);

    this.roundScore = diff;
};

/**
 * Die
 */
Avatar.prototype.die = function()
{
    BaseAvatar.prototype.die.call(this);
    this.emit('die', this);
};

/**
 * Draw head
 */
Avatar.prototype.drawHead = function()
{
    this.canvas.clear();

    if (this.og) {
        // The Flash game: a yellow dot as wide as the line, blue while Reverse is on,
        // a square while the curve turns in right angles
        var color = this.inverse ? this.ogReverseHeadColor : this.ogHeadColor,
            size  = Math.max(1, this.radius * this.ogHeadSize * this.canvas.scale);

        if (this.square) {
            this.canvas.context.fillStyle = color;
            this.canvas.context.fillRect(this.canvasRadius - size, this.canvasRadius - size, size * 2, size * 2);
        } else {
            this.canvas.drawCircle(this.canvasRadius, this.canvasRadius, size, color);
        }

        return;
    }

    this.canvas.drawCircle(
        this.canvasRadius,
        this.canvasRadius,
        this.radius * this.canvas.scale,
        this.color
    );
};

/**
 * Flash look: how far ahead of the line end the dot sits, in line radii
 *
 * @type {Number}
 */
Avatar.prototype.ogHeadLead = 0.15;

/**
 * Flash look: dot size against the line width. The line ends flat at the curve's
 * position, like Flash; its corners sit sqrt(1 + 0.15^2) = 1.01 radii from the dot
 *
 * @type {Number}
 */
Avatar.prototype.ogHeadSize = 1.12;

/**
 * OG mode head color
 *
 * @type {String}
 */
Avatar.prototype.ogHeadColor = '#ffff00';

/**
 * OG mode head color while Reverse is on (the Flash game's blue)
 *
 * @type {String}
 */
Avatar.prototype.ogReverseHeadColor = '#0000ff';

/**
 * Set inverse (redraws the head)
 *
 * @param {Boolean} inverse
 */
Avatar.prototype.setInverse = function(inverse)
{
    BaseAvatar.prototype.setInverse.call(this, inverse);
    this.drawHead();
};

/**
 * Set square turns (redraws the head)
 *
 * @param {Boolean} square
 */
Avatar.prototype.setSquare = function(square)
{
    this.square = square ? true : false;
    this.drawHead();
};

/**
 * Set tunnel (the head blinks)
 *
 * @param {Boolean} tunnel
 */
Avatar.prototype.setTunnel = function(tunnel)
{
    if (tunnel && !this.tunnel) {
        this.tunnelAt = Date.now();
    }

    this.tunnel = tunnel ? true : false;
};

/**
 * Head opacity: while Tunnel is on, the Flash head fades out and back in, 0.1 a frame at 25 fps
 *
 * @param {Number} now
 *
 * @return {Number}
 */
Avatar.prototype.getHeadAlpha = function(now)
{
    if (!this.tunnel) { return 1; }

    // From full at pickup, like the Flash head: down 0.1 a frame, then back up
    var phase = ((now - (this.tunnelAt || 0)) % 800) / 400;

    return phase < 1 ? 1 - phase : phase - 1;
};

/**
 * Draw arrow
 */
Avatar.prototype.drawArrow = function()
{
    var arrowLines = [
        [[this.arrowSize * 0.65, this.arrowSize * 0.5], [this.arrowSize * 0.95, this.arrowSize * 0.5]],
        [[this.arrowSize * 0.85, this.arrowSize * 0.4], [this.arrowSize * 0.95, this.arrowSize * 0.5], [this.arrowSize * 0.85, this.arrowSize * 0.6]]
    ];

    this.arrow.clear();

    for (var i = arrowLines.length - 1; i >= 0; i--) {
        this.arrow.drawLine(arrowLines[i], this.arrowSize * this.arrowWidth/100, this.color, 'round');
    }
};

/**
 * Update width
 */
Avatar.prototype.updateWidth = function()
{
    this.width = this.radius * 2;
    this.setScale(this.canvas.scale);
};

/**
 * Destroy
 */
Avatar.prototype.destroy = function()
{
    this.trail.clear();
    this.canvas.clear();
    this.arrow.clear();

    if (this.input) {
        this.input.detachEvents();
        this.input = null;
    }

    BaseAvatar.prototype.destroy.call(this);
};

/**
 * Clear
 */
Avatar.prototype.clear = function()
{
    BaseAvatar.prototype.clear.call(this);
    // New round: forget the last round's line now, so none of it is drawn on the new map
    this.trail.reset();
    this.ghosts.length = 0;
    this.updateWidth();
    this.drawHead();
};

/**
 * Set
 *
 * @param {String} property
 * @param {Object} value
 */
Avatar.prototype.set = function(property, value)
{
    var method = 'set' + property[0].toUpperCase() + property.slice(1);

    if (typeof(this[method]) !== 'undefined') {
        this[method](value);
    } else {
        throw 'Unknown setter ' + method;
    }
};

/**
 * Has bonus
 *
 * @return {Boolean}
 */
Avatar.prototype.hasBonus = function()
{
    return !this.bonusStack.bonuses.isEmpty();
};
