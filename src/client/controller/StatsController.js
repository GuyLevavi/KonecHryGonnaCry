/**
 * Stats Controller: public leaderboards, and your own private stats
 *
 * @param {Object} $scope
 * @param {Account} account
 */
function StatsController($scope, account)
{
    AbstractController.call(this, $scope);

    document.body.classList.remove('game-mode');

    this.show = this.show.bind(this);

    this.$scope.accounts        = account;
    this.$scope.show            = this.show;
    this.$scope.modes           = BaseRoomConfig.prototype.modes;
    this.$scope.$parent.profile = true;

    account.on('change', this.digestScope);
    this.$scope.$on('$destroy', account.off.bind(account, 'change', this.digestScope));

    this.show('ranked');
}

StatsController.prototype = Object.create(AbstractController.prototype);
StatsController.prototype.constructor = StatsController;

/**
 * Show a tab
 *
 * @param {String} tab ranked, casual or me
 */
StatsController.prototype.show = function(tab)
{
    var controller = this,
        $scope = this.$scope;

    $scope.tab     = tab;
    $scope.players = null;
    $scope.stats   = null;
    $scope.error   = null;

    fetch(tab === 'me' ? '/api/me/stats' : '/api/leaderboard?type=' + tab)
        .then(function (response) { return response.json(); })
        .then(function (data) {
            if ($scope.tab !== tab) { return; }

            $scope.players = data.players || null;
            $scope.stats   = data.recent ? data : null;
            $scope.error   = data.error || null;
            controller.digestScope();
        })
        .catch(function () {
            if ($scope.tab !== tab) { return; }

            $scope.error = 'Could not load the stats.';
            controller.digestScope();
        });
};
