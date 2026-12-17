/**
 * Player List Controller
 *
 * @param {Object} $scope
 * @param {Object} $element
 * @param {SocketClient} client
 */
function PlayerListController($scope, $element, client)
{
    if (!$scope.game) { return; }

    AbstractController.call(this, $scope);

    this.element = $element[0];
    this.client  = client;
    this.game    = this.$scope.game;

    // Binding
    this.onScore      = this.onScore.bind(this);
    this.onRoundScore = this.onRoundScore.bind(this);
    this.onRoundNew   = this.onRoundNew.bind(this);
    this.onRoundEnd   = this.onRoundEnd.bind(this);
    this.onDie        = this.onDie.bind(this);
    this.onMode       = this.onMode.bind(this);
    this.onExperiment = this.onExperiment.bind(this);
    this.detachEvents = this.detachEvents.bind(this);

    this.$scope.$on('$destroy', this.detachEvents);

    this.attachEvents();
}

PlayerListController.prototype = Object.create(AbstractController.prototype);
PlayerListController.prototype.constructor = PlayerListController;

/**
 * Attach socket Events
 */
PlayerListController.prototype.attachEvents = function()
{
    this.client.on('score', this.onScore);
    this.client.on('score:round', this.onRoundScore);
    this.client.on('game:leave', this.requestDigestScope);
    this.client.on('round:new', this.onRoundNew);
    this.client.on('round:end', this.onRoundEnd);
    this.client.on('die', this.onDie);
    this.client.on('mode', this.onMode);
    this.client.on('experiment', this.onExperiment);
};

/**
 * Attach socket Events
 */
PlayerListController.prototype.detachEvents = function()
{
    this.client.off('score', this.onScore);
    this.client.off('score:round', this.onRoundScore);
    this.client.off('game:leave', this.requestDigestScope);
    this.client.off('round:new', this.onRoundNew);
    this.client.off('round:end', this.onRoundEnd);
    this.client.off('die', this.onDie);
    this.client.off('mode', this.onMode);
    this.client.off('experiment', this.onExperiment);
};

/**
 * Get avatar related elements in DOM
 *
 * @param {Avatar} avatar
 */
PlayerListController.prototype.getElements = function(avatar)
{
    if (!avatar.elements.root) {
        avatar.elements.root       = document.getElementById('avatar-' + avatar.id);
        avatar.elements.score      = document.getElementById('avatar-score-' + avatar.id);
        avatar.elements.roundScore = document.getElementById('avatar-round-score-' + avatar.id);
        avatar.elements.jumps      = document.getElementById('avatar-jumps-' + avatar.id);

        if (avatar.local) {
            avatar.elements.root.classList.add('local');
        }
    }

    return avatar.elements;
};

/**
 * On score
 *
 * @param {Event} e
 */
PlayerListController.prototype.onScore = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        avatar.setScore(e.detail[1]);
        // The round's points are in the total now
        avatar.liveRoundScore = 0;
        this.updateScore(avatar);
    }
};

/**
 * On round score
 *
 * @param {Event} e
 */
PlayerListController.prototype.onRoundScore = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        avatar.setRoundScore(e.detail[1]);
        // Like Achtung: just the total, going up the moment someone dies
        avatar.liveRoundScore = e.detail[1];
        this.updateScore(avatar);
    }
};

/**
 * On extras event: keep everyone's jumps left in the list
 *
 * @param {Event} e
 */
PlayerListController.prototype.onExperiment = function(e)
{
    var data = e.detail, i;

    if (data.type === 'jumps') {
        this.jumpsPerRound = data.jumps;

        for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
            this.updateJumps(this.game.avatars.items[i], data.jumps);
        }
    } else if (data.type === 'jump') {
        this.updateJumps(this.game.avatars.getById(data.avatar), data.left);
    }
};

/**
 * Show how many jumps a curve has left
 *
 * @param {Avatar} avatar
 * @param {Number} left
 */
PlayerListController.prototype.updateJumps = function(avatar, left)
{
    var element = avatar ? this.getElements(avatar).jumps : null;

    if (!element) { return; }

    element.textContent = left > 0 ? '\u2934' + left : '\u29340';
    element.title       = left + (left === 1 ? ' jump left' : ' jumps left');
    element.classList.toggle('empty', !(left > 0));
};

/**
 * On round new
 *
 * @param {Event} e
 */
PlayerListController.prototype.onRoundNew = function(e)
{
    this.element.classList.add('in-round');

    for (var i = this.game.avatars.items.length - 1; i >= 0; i--) {
        this.getElements(this.game.avatars.items[i]).root.classList.remove('dead');
    }
};

/**
 * On round dnd
 *
 * @param {Event} e
 */
PlayerListController.prototype.onRoundEnd = function(e)
{
    this.element.classList.remove('in-round');
    this.reorder();
};

/**
 * On die
 *
 * @param {Event} e
 */
PlayerListController.prototype.onDie = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        this.getElements(avatar).root.classList.add('dead');
    }
};

/**
 * On mode event: a redeployed curve is alive again
 *
 * @param {Event} e
 */
PlayerListController.prototype.onMode = function(e)
{
    var avatar = e.detail.type === 'redeploy' && e.detail.delay === 0 ? this.game.avatars.getById(e.detail.avatar) : null;

    if (avatar) {
        this.getElements(avatar).root.classList.remove('dead');
    }
};

/**
 * Update score
 *
 * @param {Avatar} avatar
 */
PlayerListController.prototype.updateScore = function(avatar)
{
    this.getElements(avatar).score.textContent = avatar.score + (avatar.liveRoundScore || 0);
};


/**
 * Update round score
 *
 * @param {Avatar} avatar
 */
PlayerListController.prototype.updateRoundScore = function(avatar)
{
    // No separate "+N": the total already has the round's points (see updateScore)
    this.getElements(avatar).roundScore.textContent = '';
};

/**
 * Reorder player list
 */
PlayerListController.prototype.reorder = function() {
    var length = this.game.sortAvatars().items.length;

    for (var elements, i = 0; i < length; i++) {
        elements = this.getElements(this.game.avatars.items[i]);
        elements.root.parentNode.appendChild(elements.root);
    }
};
