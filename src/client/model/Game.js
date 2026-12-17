/**
 * Game
 *
 * @param {Room} room
 */
function Game(room)
{
    BaseGame.call(this, room);

    this.animations = [];
    this.overlay    = new GameOverlay(this);
    this.look       = room.config.getLook();
    // Achtung styling (black field, yellow frame and heads): the Flash look
    this.og         = this.look !== 'curvytron';

    if (this.og) {
        this.backgroundColor = this.ogBackgroundColor;
    }
    this.experiments = new ExperimentOverlay(this);

    this.onResize = this.onResize.bind(this);
    this.onDie    = this.onDie.bind(this);

    window.addEventListener('error', this.stop);
    window.addEventListener('resize', this.onResize);

    var jump = room.config.isExperimentOn('jump');

    for (var avatar, i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].on('die', this.onDie);
        this.avatars.items[i].setOg(this.og);
        if (this.avatars.items[i].input) {
            this.avatars.items[i].input.setJumpEnabled(jump);
        }
    }
}

Game.prototype = Object.create(BaseGame.prototype);
Game.prototype.constructor = Game;

/**
 * Margin between player an bonus stack
 *
 * @type {Number}
 */
Game.prototype.stackMargin = 15;

/**
 * Background color
 *
 * @type {String}
 */
Game.prototype.backgroundColor = '#222222';

/**
 * OG mode: background color
 *
 * @type {String}
 */
Game.prototype.ogBackgroundColor = '#000000';

/**
 * Hide: how long a fresh hidden trail takes to fade out behind the head (ms)
 *
 * @type {Number}
 */
Game.prototype.ghostFadeOut = 450;

/**
 * Hide: hidden trail comes back this long after it was drawn (ms)
 *
 * @type {Number}
 */
Game.prototype.ghostRevealDelay = 2200;

/**
 * Hide: how long the hidden trail takes to fade back in (ms)
 *
 * @type {Number}
 */
Game.prototype.ghostFadeIn = 400;

/**
 * Load DOM
 */
Game.prototype.loadDOM = function()
{
    this.render     = document.getElementById('render');
    this.gameInfos  = document.getElementById('game-infos');
    this.canvas     = new Canvas(0, 0, document.getElementById('game'));
    this.background = new Canvas(0, 0, document.getElementById('background'));
    this.effect     = new Canvas(0, 0, document.getElementById('effect'));
    this.wrapper    = document.getElementById('game-wrapper');

    if (this.wrapper) {
        this.wrapper.classList.toggle('og', this.og);
    }

    this.bonusManager.loadDOM();
    this.overlay.loadDOM();
    this.onResize();
};

/**
 * Get new frame
 */
Game.prototype.newFrame = function()
{
    this.frame = window.requestAnimationFrame(this.loop);
};

/**
 * Clear frame
 */
Game.prototype.clearFrame = function()
{
    window.cancelAnimationFrame(this.frame);
    this.frame = null;
};

/**
 * On frame
 *
 * @param {Number} step
 */
Game.prototype.onFrame = function(step)
{
    this.draw(step);
};

/**
 * On round new
 */
Game.prototype.onRoundNew = function()
{
    BaseGame.prototype.onRoundNew.call(this);
    this.overlay.clear();
    this.experiments.clear();
    this.repaint();
};

/**
 * On start
 */
Game.prototype.onStart = function()
{
    this.effect.clear();
    BaseGame.prototype.onStart.call(this);
};

/**
 * Is tie break
 *
 * @return {Boolean}
 */
Game.prototype.isTieBreak = function()
{
    var maxScore = this.maxScore;

    return this.avatars.match(function () { return this.score >= maxScore; }) !== null;
};

/**
 * Are all avatars ready?
 *
 * @return {Boolean}
 */
Game.prototype.isReady = function()
{
    return this.started ? true : BaseGame.prototype.isReady.call(this);
};

/**
 * Clear trails
 */
Game.prototype.clearTrails = function()
{
    this.clearGhosts();
    this.clearBackground();
};

/**
 * End
 */
Game.prototype.end = function()
{
    if (BaseGame.prototype.end.call(this)) {
        this.overlay.clear();
        this.overlay.hole = null;
        this.experiments.clear();
        this.overlay.draw(0);
        window.removeEventListener('error', this.stop);
        window.removeEventListener('resize', this.onResize);

        if (this.wrapper) {
            this.wrapper.classList.remove('og');
        }
    }
};

/**
 * Update size
 */
Game.prototype.setSize = function()
{
    BaseGame.prototype.setSize.call(this);
    this.onResize();
};

/**
 * Repaint
 */
/**
 * Draw between rounds (no frame loop): heads and new line, keeping the lines already drawn
 */
Game.prototype.drawIdle = function()
{
    this.effect.clear();
    this.canvas.clear();
    this.draw();
};

Game.prototype.repaint = function()
{
    this.animations.length = 0;
    this.clearGhosts();
    this.clearBackground();
    this.effect.clear();
    this.canvas.clear();
    this.draw();
};


/**
 * Draw
 *
 * @param {Number} step
 */
Game.prototype.draw = function(step)
{
    for (var animation, a = this.animations.length - 1; a >= 0; a--) {
        animation = this.animations[a];
        animation.draw();
        if (animation.done && animation.cleared) {
            this.animations.splice(a, 1);
        }
    }

    for (var avatar, i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        if (avatar.present && (avatar.alive || avatar.changed)) {
            this.clearAvatar(avatar);
            this.clearBonusStack(avatar);
        }
    }

    for (avatar, i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        if (avatar.present && (avatar.alive || avatar.changed)) {
            if (avatar.alive) {
                // Once the round is over the server stops every curve: don't keep moving the heads ahead
                avatar.update(this.frame && this.inRound ? step : 0);
            }

            this.drawTail(avatar);
            this.drawAvatar(avatar);
            // The Flash game shows no power-up icons next to the heads
            if (!this.og) {
                this.drawBonusStack(avatar);
            }

            // The Flash game has no arrow: the lead-in line shows who is who and where they head
            if (!this.frame && avatar.local && !this.og) {
                this.drawArrow(avatar);
            }
        }
    }

    this.bonusManager.draw();
    this.updateGhosts();

    if (this.overlay.hole) {
        this.eraseCircle(this.overlay.hole.x, this.overlay.hole.y, this.overlay.getHoleRadius());
    }

    this.overlay.draw(step);
    this.experiments.draw(this.overlay.canvas);
};

/**
 * Erase trails in a circle (blasts, black hole)
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
Game.prototype.eraseCircle = function(x, y, radius)
{
    var scale = this.background.scale;

    if (this.og) {
        this.background.context.globalCompositeOperation = 'destination-out';
        this.background.drawCircle(x * scale, y * scale, radius * scale, '#000');
        this.background.context.globalCompositeOperation = 'source-over';
    } else {
        this.background.drawCircle(x * scale, y * scale, radius * scale, this.backgroundColor);
    }
    this.eraseGhosts(x, y, radius);
};

/**
 * On blast
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
Game.prototype.blast = function(x, y, radius)
{
    this.eraseCircle(x, y, radius);
    this.overlay.addBlast(x, y, radius);
};

/**
 * Draw tail
 *
 * While an avatar is hidden (Hide bonus), new trail goes to its ghost list
 * instead of the map: the overlay fades it out behind the head and fades it
 * back in a moment later, then it is painted on the map for good.
 *
 * @param {Avatar} avatar
 */
Game.prototype.drawTail = function(avatar)
{
    var points = avatar.trail.getLastSegment();

    // A line that goes on is drawn from the point before, so the two pieces join round
    // (also round a Square corner); a fresh line (round start, after a hole) starts flat
    if (points && avatar.trail.lastJoin) {
        points = [avatar.trail.lastJoin].concat(points);
    }

    if (!points) { return; }

    if (avatar.hidden) {
        if (points.length > 1) {
            avatar.ghosts.push({ points: points, width: avatar.width, color: avatar.color, at: Date.now(), revealAt: null });
        }
    } else {
        this.drawTrailSegment(points, avatar.width, avatar.color);
    }
};

/**
 * Paint a trail segment on the map
 *
 * @param {Array} points
 * @param {Number} width
 * @param {String} color
 */
Game.prototype.drawTrailSegment = function(points, width, color)
{
    // The Flash game draws one path with flat ends (CapsStyle.NONE) and round joins: holes and
    // line ends are square, bends are round
    this.background.drawLineScaled(points, width, color, this.og ? 'butt' : 'round');
};

/**
 * Opacity of a hidden trail segment, or -1 once it is fully back
 *
 * @param {Object} ghost
 * @param {Number} now
 *
 * @return {Number}
 */
Game.prototype.getGhostAlpha = function(ghost, now)
{
    var age      = now - ghost.at,
        fadeOut  = Math.max(0, 1 - age / this.ghostFadeOut),
        revealAt = ghost.at + this.ghostRevealDelay,
        fadeIn;

    if (ghost.revealAt !== null) {
        revealAt = Math.min(revealAt, ghost.revealAt);
    }

    fadeIn = (now - revealAt) / this.ghostFadeIn;

    if (fadeIn >= 1) { return -1; }

    return Math.max(fadeOut, fadeIn, 0);
};

/**
 * Draw hidden trails (fading out, then back in) and paint the ones that are fully back
 */
Game.prototype.updateGhosts = function()
{
    var canvas = this.overlay.ghostCanvas,
        now    = Date.now(),
        avatar, ghost, alpha, i, g;

    if (canvas) {
        canvas.clear();
    }

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];

        for (g = 0; g < avatar.ghosts.length; g++) {
            ghost = avatar.ghosts[g];
            alpha = this.getGhostAlpha(ghost, now);

            if (alpha < 0) {
                this.drawTrailSegment(ghost.points, ghost.width, ghost.color);
                avatar.ghosts.splice(g--, 1);
            } else if (alpha > 0 && canvas) {
                canvas.setOpacity(alpha);
                canvas.drawLineScaled(ghost.points, ghost.width, ghost.color, 'round');
            }
        }
    }

    if (canvas) {
        canvas.setOpacity(1);
    }
};

/**
 * Forget hidden trails in a circle (blasts, black hole)
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
Game.prototype.eraseGhosts = function(x, y, radius)
{
    var ghosts, points, i, g, p, inside;

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        ghosts = this.avatars.items[i].ghosts;

        for (g = ghosts.length - 1; g >= 0; g--) {
            points = ghosts[g].points;
            inside = false;

            for (p = points.length - 1; p >= 0 && !inside; p--) {
                inside = Math.pow(points[p][0] - x, 2) + Math.pow(points[p][1] - y, 2) < Math.pow(radius + ghosts[g].width, 2);
            }

            if (inside) {
                ghosts.splice(g, 1);
            }
        }
    }
};

/**
 * Forget every hidden trail
 */
Game.prototype.clearGhosts = function()
{
    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].ghosts.length = 0;
    }

    if (this.overlay.ghostCanvas) {
        this.overlay.ghostCanvas.clear();
    }
};

/**
 * Draw avatar
 *
 * @param {Avatar} avatar
 */
Game.prototype.drawAvatar = function(avatar)
{
    var alpha = this.og ? avatar.getHeadAlpha(Date.now()) : 1;

    if (alpha < 1) {
        this.canvas.context.globalAlpha = alpha;
        this.canvas.drawImageTo(avatar.canvas.element, avatar.startX, avatar.startY);
        this.canvas.context.globalAlpha = 1;
    } else {
        this.canvas.drawImageTo(avatar.canvas.element, avatar.startX, avatar.startY);
    }

    avatar.clearX     = avatar.startX;
    avatar.clearY     = avatar.startY;
    avatar.clearWidth = avatar.canvas.element.width;
};

/**
 * Clear bonus from the canvas
 *
 * @param {Bonus} bonus
 */
Game.prototype.clearAvatar = function(avatar)
{
    this.canvas.clearZone(avatar.clearX, avatar.clearY, avatar.clearWidth, avatar.clearWidth);
};

/**
 * Clear bonus stack
 *
 * @param {Avatar} avatar
 */
Game.prototype.clearBonusStack = function(avatar)
{
    if (avatar.bonusStack.lastWidth) {
        this.canvas.clearZone(
            avatar.startX + this.stackMargin,
            avatar.startY + this.stackMargin,
            avatar.bonusStack.lastWidth,
            avatar.bonusStack.lastHeight
        );
    }
};


/**
 * Draw bonus stack
 *
 * @param {Avatar} avatar
 */
Game.prototype.drawBonusStack = function(avatar)
{
    if (avatar.hasBonus()) {
        avatar.bonusStack.lastWidth  = avatar.bonusStack.canvas.element.width;
        avatar.bonusStack.lastHeight = avatar.bonusStack.canvas.element.height;

        this.canvas.drawImageTo(
            avatar.bonusStack.canvas.element,
            avatar.startX + this.stackMargin,
            avatar.startY + this.stackMargin
        );
    }
};

/**
 * Draw arrow
 *
 * @param {Avatar} avatar
 */
Game.prototype.drawArrow = function(avatar)
{
    this.effect.drawImageScaledAngle(avatar.arrow.element, avatar.x - 5, avatar.y - 5, 10, 10, avatar.angle);
};

/**
 * Clear background with color
 */
Game.prototype.clearBackground = function()
{
    if (this.og) {
        // The Flash game draws power-ups under the lines: the line layer stays see-through
        this.background.clear();
    } else {
        this.background.color(this.backgroundColor);
    }
};

/**
 * On die
 *
 * @param {Event} event
 */
Game.prototype.onDie = function(event)
{
    // The Flash game shows nothing when a curve dies, it only plays the sound
    if (!this.og) {
        this.animations.push(new Explode(event.detail, this.effect));
    }
};

/**
 * On resize
 */
Game.prototype.onResize = function()
{
    var w=window,d=document,e=d.documentElement,g=document.body,x=w.innerWidth||e.clientWidth||g.clientWidth,y=w.innerHeight||e.clientHeight||g.clientHeight;

    var width = Math.floor(Math.min(x - this.gameInfos.clientWidth - 8, y - 8)),
        scale = width / this.size,
        lines = Math.max(width, this.background.element.width || 0),
        avatar;

    // Going full screen, a browser can report a window with no room at all for a moment:
    // keep the last size rather than shrink the field to nothing
    if (!(width >= 50)) {
        return;
    }

    this.render.style.width  = (width + 8) + 'px';
    this.render.style.height = (width + 8) + 'px';
    this.canvas.setDimension(width, width, scale);
    this.effect.setDimension(width, width, scale);

    // The lines are kept at the largest size the field has had, and only shown smaller:
    // resizing the window (or going full screen and back) never blurs or loses them
    if (lines !== this.background.element.width) {
        this.background.setDimension(lines, lines, lines / this.size, true);
    } else {
        this.background.setScale(lines / this.size);
    }

    this.background.element.style.width  = width + 'px';
    this.background.element.style.height = width + 'px';
    this.bonusManager.setDimension(width, scale);
    this.overlay.setDimension(width, scale);

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];

        avatar.setScale(scale);

        if (typeof(avatar.input) !== 'undefined') {
            avatar.input.setWidth(x);
        }
    }

    // Resizing empties the heads' canvases: between rounds no frame would draw them again
    if (this.started && !this.frame) {
        this.drawIdle();
    }
};
