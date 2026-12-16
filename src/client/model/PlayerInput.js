/**
 * Player input
 */
function PlayerInput(avatar, binding)
{
    EventEmitter.call(this);

    this.avatar  = avatar;
    this.key     = false;
    this.active  = [false, false];
    this.pressedAt = [0, 0];
    this.move    = 0;
    this.width   = 0;
    this.binding = typeof(binding) !== 'undefined' ? binding : this.defaultBinding;

    // Two thumbs land less together than two fingers on keys
    if (PlayerInput.isTouchBinding(this.binding[0]) && PlayerInput.isTouchBinding(this.binding[1])) {
        this.jumpWindow = this.touchJumpWindow;
        this.touch      = true;
    }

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
PlayerInput.prototype.defaultBinding = [37, 39];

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
                // Not passive, so preventDefault can stop the page from scrolling or zooming
                window.addEventListener('touchstart', this.onTouch, PlayerInput.touchOptions);
                window.addEventListener('touchmove', this.onTouch, PlayerInput.touchOptions);
                window.addEventListener('touchend', this.onTouch, PlayerInput.touchOptions);
                window.addEventListener('touchcancel', this.onTouch, PlayerInput.touchOptions);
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
                window.removeEventListener('touchstart', this.onTouch, PlayerInput.touchOptions);
                window.removeEventListener('touchmove', this.onTouch, PlayerInput.touchOptions);
                window.removeEventListener('touchend', this.onTouch, PlayerInput.touchOptions);
                window.removeEventListener('touchcancel', this.onTouch, PlayerInput.touchOptions);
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
    if (PlayerInput.isTouchBinding(binding)) {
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
 * Touch listener options: not passive, so a touch on the field can't scroll or zoom the page
 *
 * @type {Object}
 */
PlayerInput.touchOptions = {passive: false};

/**
 * Touch bindings: the left and the right half of the screen
 *
 * @type {Array}
 */
PlayerInput.touchBinding = ['touch:left', 'touch:right'];

/**
 * Is this binding a touch zone? Older saved profiles hold a Touch object.
 *
 * @param {*} binding
 *
 * @return {Boolean}
 */
PlayerInput.isTouchBinding = function(binding)
{
    if (typeof(binding) === 'string') {
        return binding.indexOf('touch') === 0;
    }

    return typeof(Touch) !== 'undefined' && binding instanceof Touch;
};

/**
 * Should a touch on this element steer? Buttons, links and form fields keep working.
 *
 * @param {Element} target
 *
 * @return {Boolean}
 */
PlayerInput.isSteeringTarget = function(target)
{
    return !(target && target.closest && target.closest('a, button, input, select, textarea, label, .btn, .btn-toggle, .room-chat, .no-steer'));
};

/**
 * On touch: hold the left half of the screen to turn left, the right half to turn right.
 * Every finger counts, so a second finger never cancels the first one.
 *
 * @param {Event} e
 */
PlayerInput.prototype.onTouch = function(e)
{
    var center = (window.innerWidth || document.documentElement.clientWidth) / 2,
        held = [false, false],
        steering = false,
        i, touch;

    for (i = e.touches.length - 1; i >= 0; i--) {
        touch = e.touches[i];
        if (PlayerInput.isSteeringTarget(touch.target)) {
            held[touch.clientX < center ? 0 : 1] = true;
            steering = true;
        }
    }

    for (i = e.changedTouches.length - 1; i >= 0; i--) {
        steering = steering || PlayerInput.isSteeringTarget(e.changedTouches[i].target);
    }

    // Keep taps on the field from scrolling, zooming or bringing up the copy menu
    if (steering && e.cancelable) {
        e.preventDefault();
    }

    // Let go first, so a finger sliding over the middle doesn't hold both sides for a moment (a jump),
    // then press the side touched last after the other one, so the last finger steers
    var order = [0, 1];

    if (e.type === 'touchstart' && e.changedTouches.length) {
        order = e.changedTouches[0].clientX < center ? [1, 0] : [0, 1];
    }

    this.setTouchSides(held, false, order);
    this.setTouchSides(held, true, order);
};

/**
 * Apply the halves of the screen held to the touch bindings
 *
 * @param {Array} held Left and right half held
 * @param {Boolean} pressed Only apply the sides now in this state
 * @param {Array} order Sides in the order to apply them
 */
PlayerInput.prototype.setTouchSides = function(held, pressed, order)
{
    var o, i, side, binding;

    for (o = 0; o < order.length; o++) {
        if (held[order[o]] !== pressed) { continue; }

        for (i = 0; i < this.binding.length; i++) {
            binding = this.binding[i];
            if (PlayerInput.isTouchBinding(binding)) {
                side = binding === 'touch:right' ? 1 : (binding === 'touch:left' ? 0 : i);
                if (side === order[o]) {
                    this.setActive(i, pressed);
                }
            }
        }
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
    if (this.active[index] !== pressed) {
        this.active[index] = pressed;
        if (pressed) { this.pressedAt[index] = Date.now(); }
        // Like the Flash game: the key pressed last steers, and letting it go goes straight,
        // even with the other key still held
        if (pressed) {
            this.direction = index === 0 ? -1 : 1;
        } else if (this.direction === (index === 0 ? -1 : 1)) {
            // On a touch screen, lifting one thumb goes back to the one still down
            this.direction = this.touch && this.active[1 - index] ? (index === 0 ? 1 : -1) : 0;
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
 * Steering by touch?
 *
 * @type {Boolean}
 */
PlayerInput.prototype.touch = false;

/**
 * Max time between the two key presses for a jump (ms)
 *
 * @type {Number}
 */
PlayerInput.prototype.jumpWindow = 80;

/**
 * Max time between the two thumbs for a jump on a touch screen (ms)
 *
 * @type {Number}
 */
PlayerInput.prototype.touchJumpWindow = 120;

/**
 * Resolve
 */
PlayerInput.prototype.resolve = function()
{
    var move = this.direction ? this.direction : false;

    // Jump only when both keys go down together, so rolling from one key to the other doesn't jump
    if (this.active[0] && this.active[1] && Math.abs(this.pressedAt[0] - this.pressedAt[1]) <= this.jumpWindow) {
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
