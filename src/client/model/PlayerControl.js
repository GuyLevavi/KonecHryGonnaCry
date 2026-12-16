/**
 * While a control waits for a new key, a tap picks a half of the screen,
 * stored as a plain string so it can be saved with the profile
 *
 * @param {Event} e
 */
TouchMapper.prototype.onTouch = function(e)
{
    var touch = e.changedTouches[0],
        center = (window.innerWidth || document.documentElement.clientWidth) / 2;

    if (!PlayerInput.isSteeringTarget(touch.target)) {
        return;
    }

    e.preventDefault();

    this.stop();
    this.setValue(touch.clientX < center ? 'touch:left' : 'touch:right');

    return false;
};

/**
 * Show which half of the screen a touch control uses
 *
 * @param {String} value
 *
 * @return {String}
 */
TouchMapper.prototype.guessChar = function(value)
{
    return value === 'touch:right' ? 'Tap ▶' : (value === 'touch:left' ? '◀ Tap' : 'Tap');
};

/**
 * Player control
 */
function PlayerControl(value, icon)
{
    EventEmitter.call(this);

    this.icon      = icon;
    this.listening = false;
    this.pending   = false;
    this.onDone    = null;
    this.mappers   = new Collection();

    this.start = this.start.bind(this);
    this.stop  = this.stop.bind(this);

    this.addMapper('keyboard', new KeyboardMapper());
    this.addMapper('touch', new TouchMapper());
    this.addMapper('gamepad', new GamepadMapper(gamepadListener, true));

    this.mapper = this.mappers.getById('keyboard');

    this.mapper.setValue(value);
}

PlayerControl.prototype = Object.create(EventEmitter.prototype);
PlayerControl.prototype.constructor = PlayerControl;

/**
 * Create mapper
 *
 * @param {String} id
 * @param {Mapper} mapper
 */
PlayerControl.prototype.addMapper = function(id, mapper)
{
    var control = this;

    mapper.id = id;

    mapper.on('change', function (e) { return control.setMapper(mapper); });
    mapper.on('listening:stop', this.stop);

    this.mappers.add(mapper);
};

/**
 * Set mapper
 *
 * @param {Mapper} mapper
 */
PlayerControl.prototype.setMapper = function(mapper)
{
    this.mapper = mapper;
    this.emit('change');
};

/**
 * Get mapping
 *
 * @return {Object}
 */
PlayerControl.prototype.getMapping = function()
{
    return {
        'mapper': this.mapper.id,
        'value': this.mapper.value
    };
};

/**
 * Load mapping
 *
 * @param {Object} mapping
 */
PlayerControl.prototype.loadMapping = function(mapping)
{
    var mapper = this.mappers.getById(mapping.mapper);

    if (mapper) {
        this.setMapper(mapper);
        this.mapper.setValue(mapping.value);
    }
};

/**
 * Toggle
 */
PlayerControl.prototype.toggle = function()
{
    if (this.mapper.listening) {
        this.stop();
    } else {
        this.start();
    }
};

/**
 * Start listening
 */
PlayerControl.prototype.start = function()
{
    this.listening = true;
    this.pending   = false;

    for (var i = this.mappers.items.length - 1; i >= 0; i--) {
        this.mappers.items[i].start();
    }
};

/**
 * Start listening
 */
PlayerControl.prototype.stop = function()
{
    var wasListening = this.listening;

    this.listening = false;

    for (var i = this.mappers.items.length - 1; i >= 0; i--) {
        this.mappers.items[i].stop();
    }

    if (wasListening && this.onDone) {
        var callback = this.onDone;
        this.onDone = null;
        callback();
    }
};

/**
 * Bind a set of controls one after the other, like the Flash game:
 * every key waits for a new press, left first, then right.
 * Called again while binding, it cancels.
 *
 * @param {Array} controls
 */
PlayerControl.bindSequence = function(controls)
{
    var binding = false, i;

    for (i = 0; i < controls.length; i++) {
        binding = binding || controls[i].listening || controls[i].pending;
    }

    for (i = 0; i < controls.length; i++) {
        controls[i].onDone  = null;
        controls[i].pending = false;
        if (controls[i].listening) {
            controls[i].stop();
        }
    }

    if (binding) {
        return;
    }

    for (i = 1; i < controls.length; i++) {
        controls[i].pending = true;
    }

    var next = function (index) {
        if (index >= controls.length) { return; }

        controls[index].onDone = function () {
            // The key that set this one must not also set the next one
            setTimeout(function () { if (controls[index + 1] && controls[index + 1].pending) { next(index + 1); } }, 0);
        };

        controls[index].start();
    };

    next(0);
};
