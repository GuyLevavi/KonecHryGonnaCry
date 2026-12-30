/**
 * Kill Log Controller
 *
 * @param {Object} $scope
 * @param {Object} $interpolate
 * @param {SocketClient} client
 */
function KillLogController($scope, $interpolate, client)
{
    if (!$scope.game) { return; }

    AbstractController.call(this, $scope);

    this.client    = client;
    this.game      = $scope.game;
    this.element   = document.getElementById('kill-log-feed');
    this.templates = {
        suicide: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> committed suicide'),
        kill: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> was killed by <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
        crash: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> crashed on <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
        wall: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> crashed on the wall'),
        storm: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> was caught by the storm'),
        potato: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> blew up holding the hot potato'),
        hole: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> fell into the black hole'),
        blast: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> was caught in <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>\'s bomb'),
        setup: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> was set up by <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>')
    };

    this.clear = this.clear.bind(this);
    this.onDie = this.onDie.bind(this);

    this.client.on('die', this.onDie);
    this.client.on('round:new', this.clear);
}

KillLogController.prototype = Object.create(AbstractController.prototype);
KillLogController.prototype.constructor = KillLogController;

/**
 * On die
 *
 * @param {Event} e
 */
KillLogController.prototype.onDie = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        this.display(new MessageDie(avatar, e.detail[1] ? this.game.avatars.getById(e.detail[1]) : null, e.detail[2], e.detail[3]));
    }
};

/**
 * Display the given message
 *
 * @param {string} message
 */
KillLogController.prototype.display = function(message) {
    var template = this.templates[message.type] || (message.killerPlayer ? this.templates.crash : this.templates.wall),
        content  = '<span class="message-icon icon-dead"></span>' + template({
            deadPlayer: this.escape(message.deadPlayer),
            killerPlayer: this.escape(message.killerPlayer)
        }),
        item    = this.element.children[0];

    item.innerHTML = content;
    this.element.appendChild(item);
};

/**
 * A player's name and color, safe to use as HTML
 *
 * @param {Object|null} player
 *
 * @return {Object|null}
 */
KillLogController.prototype.escape = function(player)
{
    var escape = function (text) {
        return String(text).replace(/[&<>"']/g, function (character) { return '&#' + character.charCodeAt(0) + ';'; });
    };

    return player ? {name: escape(player.name), color: escape(player.color)} : null;
};

/**
 * Clear
 */
KillLogController.prototype.clear = function()
{
    for (var i = this.element.children.length - 1; i >= 0; i--) {
        this.element.children[i].innerHTML = '';
    }
};
