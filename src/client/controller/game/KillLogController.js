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
        shot: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> was shot by <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
        echo: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> crashed into the past of <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
        loop: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> crashed into the past of <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
        quantum: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> crashed into a quantum branch of <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
        revenge: $interpolate('<span style="color: {{ ::deadPlayer.color }}">{{ ::deadPlayer.name }}</span> hit the revenge wall of <span style="color: {{ ::killerPlayer.color }}">{{ ::killerPlayer.name }}</span>'),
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
        content  = '<span class="message-icon icon-dead"></span>' + template(message),
        item    = this.element.children[0];

    item.innerHTML = content;
    this.element.appendChild(item);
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
