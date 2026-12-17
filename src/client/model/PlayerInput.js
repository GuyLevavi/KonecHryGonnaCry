/**
 * Player input
 */
function PlayerInput(avatar, binding)
{
    EventEmitter.call(this);

    this.avatar  = avatar;
    this.key     = false;
    this.active  = [false, false, false];
    this.pressedAt = [0, 0, 0];
    this.jumpEnabled = true;
    this.move    = 0;
    this.width   = 0;
    this.binding = typeof(binding) !== 'undefined' ? binding : this.defaultBinding;

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp   = this.onKeyUp.bind(this);
    this.onAxis    = this.onAxis.bind(this);
    this.onButton  = this.onButton.bind(this);
    this.onTouch   = this.onTouch.bind(this);

    this.attachEvents();
}

PlayerInput.prototype = Object.create(EventEmitter.prototype);
PlayerInput.prototype.constructor = PlayerInput;

/**
 * Key binding
 *
 * @type {Object}
 */
PlayerInput.prototype.defaultBinding = [37, 39, 38];

/**
 * Index of the jump key in the binding
 *
 * @type {Number}
 */
PlayerInput.prototype.jumpIndex = 2;

/**
 * Turn the jump key on or off (the Jump extra)
 *
 * @param {Boolean} enabled
 */
PlayerInput.prototype.setJumpEnabled = function(enabled)
{
    this.jumpEnabled = enabled ? true : false;
};

/**
 * Has this player a key of its own for jumps?
 *
 * @return {Boolean}
 */
PlayerInput.prototype.hasJumpKey = function()
{
    var key = this.binding[this.jumpIndex];

    return typeof(key) !== 'undefined' && key !== null;
};

/**
 * Attach events
 */
PlayerInput.prototype.attachEvents = function()
{
    var listening = [],
        binding, type;

    for (var i = this.binding.length - 1; i >= 0; i--) {
        binding = this.binding[i];
        type = this.getBindingType(binding);

        if (listening.indexOf(type) < 0) {
            listening.push(type);

            if (type === 'keyboard') {
                window.addEventListener('keydown', this.onKeyDown);
                window.addEventListener('keyup', this.onKeyUp);
            } else if (type === 'touch') {
                window.addEventListener('touchstart', this.onTouch);
                window.addEventListener('touchend', this.onTouch);
                window.addEventListener('touchleave', this.onTouch);
                window.addEventListener('touchcancel', this.onTouch);
            } else if (new RegExp('^gamepad:\\d+:button').test(type)) {
                gamepadListener.on(type, this.onButton);
            } else {
                gamepadListener.on(type, this.onAxis);
            }
        }
    }
};

/**
 * Detach events
 */
PlayerInput.prototype.detachEvents = function()
{
    var listening = [],
        binding, type;

    for (var i = this.binding.length - 1; i >= 0; i--) {
        binding = this.binding[i];
        type = this.getBindingType(binding);

        if (listening.indexOf(type) < 0) {
            listening.push(type);

            if (type === 'keyboard') {
                window.removeEventListener('keydown', this.onKeyDown);
                window.removeEventListener('keyup', this.onKeyUp);
            } else if (type === 'touch') {
                window.removeEventListener('touchstart', this.onTouch);
                window.removeEventListener('touchend', this.onTouch);
                window.removeEventListener('touchleave', this.onTouch);
                window.removeEventListener('touchcancel', this.onTouch);
            } else if (new RegExp('^gamepad:\\d+:button').test(type)) {
                gamepadListener.off(type, this.onButton);
            } else {
                gamepadListener.off(type, this.onAxis);
            }
        }
    }
};

/**
 * Get binding type
 *
 * @param {String} binding
 *
 * @return {String}
 */
PlayerInput.prototype.getBindingType = function(binding)
{
    if (typeof(Touch) !== 'undefined' && binding instanceof Touch) {
        return 'touch';
    }

    var matches = new RegExp('^(gamepad:(\\d+):(button|axis):(\\d+))').exec(binding);

    return matches ? matches[1] : 'keyboard';
};

/**
 * On Key Down
 *
 * @param {Event} e
 */
PlayerInput.prototype.onKeyDown = function(e)
{
    var index = this.binding.indexOf(e.keyCode);

    if (index >= 0) {
        this.setActive(index, true);
    }
};

/**
 * On Key Down
 *
 * @param {Event} e
 */
PlayerInput.prototype.onKeyUp = function(e)
{
    var index = this.binding.indexOf(e.keyCode);

    if (index >= 0) {
        this.setActive(index, false);
    }
};

/**
 * On axis
 *
 * @param {Event} e
 */
PlayerInput.prototype.onAxis = function(e)
{
    var index = this.binding.indexOf('gamepad:' + e.detail.gamepad.index + ':axis:' + e.detail.axis + ':' + e.detail.value);

    if (index >= 0) {
        this.setActive(index, true);
    } else {
        for (var i = this.binding.length - 1; i >= 0; i--) {
            if (new RegExp('^gamepad:' + e.detail.gamepad.index + ':axis:' + e.detail.axis).test(this.binding[i])) {
                this.setActive(i, false);
            }
        }
    }
};

/**
 * On button
 *
 * @param {Event} e
 */
PlayerInput.prototype.onButton = function(e)
{
    var index = this.binding.indexOf('gamepad:' + e.detail.gamepad.index + ':button:' + e.detail.index);

    if (index >= 0) {
        this.setActive(index, e.detail.pressed);
    }
};

/**
 * On touch start
 *
 * @param {Event} e
 */
PlayerInput.prototype.onTouch = function(e)
{
    e.preventDefault();

    var center = this.width/2,
        tests = [],
        t, i, x;

    for (i = Math.min(this.binding.length, this.jumpIndex) - 1; i >= 0; i--) {
        if (this.binding[i] instanceof Touch) {
            tests.push({index: i, result: false});
        }
    }

    for (i = e.touches.length - 1; i >= 0; i--) {
        for (t = tests.length - 1; t >= 0; t--) {
            x = e.touches[i].screenX;
            if (tests[t].index === 0 ? x < center : x >= center) {
                tests[t].result = true;
            }
        }
    }

    for (i = tests.length - 1; i >= 0; i--) {
        this.setActive(tests[i].index, tests[i].result);
    }
};

/**
 * Resolve
 *
 * @param {Number} index
 * @param {Boolean} pressed
 */
PlayerInput.prototype.setActive = function(index, pressed)
{
    if (index === this.jumpIndex) {
        // The jump key: one jump per press, it doesn't steer
        if (this.active[index] !== pressed) {
            this.active[index] = pressed;
            if (pressed && this.jumpEnabled) {
                this.emit('jump', {avatar: this.avatar});
            }
        }
        return;
    }

    if (this.active[index] !== pressed) {
        this.active[index] = pressed;
        if (pressed) { this.pressedAt[index] = Date.now(); }
        // Like the Flash game: the key pressed last steers, and letting it go goes straight,
        // even with the other key still held
        if (pressed) {
            this.direction = index === 0 ? -1 : 1;
        } else if (this.direction === (index === 0 ? -1 : 1)) {
            this.direction = 0;
        }
        this.resolve();
    }
};

/**
 * Current direction: the last key pressed, -1 left, 1 right, 0 straight
 *
 * @type {Number}
 */
PlayerInput.prototype.direction = 0;

/**
 * Max time between the two key presses for a jump (ms)
 *
 * @type {Number}
 */
PlayerInput.prototype.jumpWindow = 80;

/**
 * Resolve
 */
PlayerInput.prototype.resolve = function()
{
    var move = this.direction ? this.direction : false;

    // Without a jump key of its own: jump when both keys go down together, so rolling from one
    // key to the other doesn't jump
    if (this.jumpEnabled && !this.hasJumpKey() && this.active[0] && this.active[1] && Math.abs(this.pressedAt[0] - this.pressedAt[1]) <= this.jumpWindow) {
        this.emit('jump', {avatar: this.avatar});
    }

    if (this.move !== move) {
        this.setMove(move);
    }
};

/**
 * Use gamepad?
 *
 * @return {Boolean}
 */
PlayerInput.prototype.useGamepad = function()
{
    for (var i = this.binding.length - 1; i >= 0; i--) {
        if (new RegExp('^gamepad:').test(this.getBindingType(this.binding[i]))) {
            return true;
        }
    }

    return false;
};

/**
 * Set move
 *
 * @param {Boolean} move
 */
PlayerInput.prototype.setMove = function(move)
{
    this.move = move;
    this.emit('move', {avatar: this.avatar, move: move});
};

/**
 * Set width
 *
 * @param {Number} width
 */
PlayerInput.prototype.setWidth = function(width)
{
    this.width = width;
};
