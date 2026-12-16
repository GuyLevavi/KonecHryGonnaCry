/**
 * Player
 *
 * @param {Number} id
 * @param {String} client
 * @param {String} name
 * @param {String} color
 * @param {Boolean} ready
 */
function Player(id, client, name, color, ready)
{
    BasePlayer.call(this, client, name, color, ready);

    this.id       = id;
    this.local    = false;
    this.controls = null;
    this.vote     = false;
    this.kicked   = false;
    this.position = this.client.id + '-' + this.id;

    this.onControlChange = this.onControlChange.bind(this);

    this.client.players.add(this);
}

Player.prototype = Object.create(BasePlayer.prototype);
Player.prototype.constructor = Player;

/**
 * Set local
 *
 * @param {Boolean} local
 */
Player.prototype.setLocal = function(local)
{
    this.local = local;

    this.initControls();
};

/**
 * Init controls
 */
Player.prototype.initControls = function()
{
    if (!this.controls) {
        this.controls = [
            new PlayerControl(37, 'icon-left-dir'),
            new PlayerControl(39, 'icon-right-dir')
        ];

        for (var i = this.controls.length - 1; i >= 0; i--) {
            this.controls[i].on('change', this.onControlChange);
        }
    }
};

/**
 * Set both keys again, left then right
 */
Player.prototype.bindControls = function()
{
    PlayerControl.bindSequence(this.controls);
};

/**
 * Get controls mapping
 *
 * @return {Array}
 */
Player.prototype.getMapping = function()
{
    var mapping = new Array(this.controls.length);

    for (var i = this.controls.length - 1; i >= 0; i--) {
        mapping[i] = this.controls[i].getMapping();
    }

    return mapping;
};

/**
 * Steer by touch: hold the left or the right half of the screen
 */
Player.prototype.setTouch = function()
{
    for (var i = this.controls.length - 1; i >= 0; i--) {
        this.controls[i].mappers.getById('touch').setValue(PlayerInput.touchBinding[i]);
    }
};

/**
 * Steer with the arrow keys again
 */
Player.prototype.setKeyboard = function()
{
    var keys = [37, 39];

    for (var i = this.controls.length - 1; i >= 0; i--) {
        this.controls[i].mappers.getById('keyboard').setValue(keys[i]);
    }
};

/**
 * Does this player steer by touch?
 *
 * @return {Boolean}
 */
Player.prototype.usesTouch = function()
{
    return !!this.controls && this.controls[0].mapper.id === 'touch' && PlayerInput.isTouchBinding(this.controls[0].mapper.value);
};

/**
 * On change
 *
 * @param {Event} e
 */
Player.prototype.onControlChange = function(e)
{
    this.emit('control:change');
};

/**
 * Get binding
 *
 * @return {Array}
 */
Player.prototype.getBinding = function()
{
    return [this.controls[0].mapper.value, this.controls[1].mapper.value];
};

/**
 * Should this player be considered master?
 *
 * @return {Boolean}
 */
Player.prototype.isMaster = function ()
{
    return this.client.master && this.client.players.getIdIndex(this.id) === 0;
};
