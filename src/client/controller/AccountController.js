/**
 * Account Controller: the sign-in corner of the header
 *
 * @param {Object} $scope
 * @param {Account} account
 */
function AccountController($scope, account)
{
    AbstractController.call(this, $scope);

    this.$scope.accounts = account;

    account.on('change', this.digestScope);
}

AccountController.prototype = Object.create(AbstractController.prototype);
AccountController.prototype.constructor = AccountController;
