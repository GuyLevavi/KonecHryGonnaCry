/**
 * Room Controller
 *
 * @param {Object} $scope
 * @param {RoomRepository} RoomRepository
 * @param {Account} account
 */
function RoomConfigController($scope, repository, account)
{
    AbstractController.call(this, $scope);

    this.repository = repository;
    this.config     = null;

    // Binding:
    this.onJoined     = this.onJoined.bind(this);
    this.toggleBonus  = this.toggleBonus.bind(this);
    this.togglePreset = this.togglePreset.bind(this);
    this.setOpen      = this.setOpen.bind(this);
    this.setMaxScore  = this.setMaxScore.bind(this);
    this.setPassword  = this.setPassword.bind(this);
    this.setMaxPlayers = this.setMaxPlayers.bind(this);
    this.setVariable  = this.setVariable.bind(this);
    this.setMode      = this.setMode.bind(this);
    this.toggleArcade = this.toggleArcade.bind(this);
    this.setLook      = this.setLook.bind(this);
    this.toggleExperiment = this.toggleExperiment.bind(this);
    this.applyNightPreset = this.applyNightPreset.bind(this);
    this.toggleRule   = this.toggleRule.bind(this);
    this.toggleRanked = this.toggleRanked.bind(this);

    // Hydrating scope
    this.$scope.toggleBonus  = this.toggleBonus;
    this.$scope.togglePreset = this.togglePreset;
    this.$scope.setOpen      = this.setOpen;
    this.$scope.setMaxScore  = this.setMaxScore;
    this.$scope.setPassword  = this.setPassword;
    this.$scope.setMaxPlayers = this.setMaxPlayers;
    this.$scope.setVariable  = this.setVariable;
    this.$scope.setMode      = this.setMode;
    this.$scope.toggleArcade = this.toggleArcade;
    this.$scope.setLook      = this.setLook;
    this.$scope.toggleExperiment = this.toggleExperiment;
    this.$scope.applyNightPreset = this.applyNightPreset;
    this.$scope.toggleRule   = this.toggleRule;
    this.$scope.toggleRanked = this.toggleRanked;
    this.$scope.accounts     = account;
    this.$scope.rankedError  = null;

    this.repository.on('config:open', this.digestScope);
    this.repository.on('config:max-score', this.digestScope);
    this.repository.on('config:max-players', this.digestScope);
    this.repository.on('config:variable', this.digestScope);
    this.repository.on('config:bonus', this.digestScope);
    this.repository.on('config:mode', this.digestScope);
    this.repository.on('config:arcade', this.digestScope);
    this.repository.on('config:look', this.digestScope);
    this.repository.on('config:experiments', this.digestScope);
    this.repository.on('config:all', this.digestScope);

    this.$scope.$parent.$watch('room', this.onJoined);
}

RoomConfigController.prototype = Object.create(AbstractController.prototype);
RoomConfigController.prototype.constructor = RoomConfigController;

/**
 * On room joined
 */
RoomConfigController.prototype.onJoined = function()
{
    if (this.$scope.$parent.room) {
        this.config = this.$scope.$parent.room.config;
        this.$scope.config = this.config;
    }
};

/**
 * Can we change the rules? Only the host, and never in a ranked room.
 *
 * @return {Boolean}
 */
RoomConfigController.prototype.canSetRules = function()
{
    return this.repository.amIMaster() && !this.config.ranked;
};

/**
 * Make the room ranked, or casual again
 */
RoomConfigController.prototype.toggleRanked = function()
{
    if (this.repository.amIMaster()) {
        var controller = this;

        this.repository.setConfigRanked(!this.config.ranked, function (result) {
            controller.repository.applyConfig(controller.config, result.config);
            controller.$scope.rankedError = result.error;
            controller.digestScope();
        });
    }
};

/**
 * Toggle bonus
 *
 * @param {String} bonus
 */
RoomConfigController.prototype.toggleBonus = function(bonus)
{
    if (this.config.bonusExists(bonus) && this.canSetRules()) {
        var config = this.config;

        this.repository.setConfigBonus(bonus, function (result) {
            config.setBonus(bonus, result.enabled);
        });
    } else {
        console.error('Unknown bonus: %s', bonus.type);
    }
};

/**
 * Toggle preset
 *
 * @param {String} bonus
 */
RoomConfigController.prototype.togglePreset = function(preset)
{
    if (this.config.preset === preset) {
        if (preset === this.config.getDefaultPreset()) {
            return;
        }

        return this.applyPreset(this.config.getDefaultPreset());
    }

    this.applyPreset(preset);
};

/**
 * Apply the given preset
 *
 * @param {Preset} preset
 */
RoomConfigController.prototype.applyPreset = function(preset)
{
    if (this.canSetRules()) {
        for (var bonus in this.config.bonuses) {
            if (this.config.isBonusVisible(bonus) && this.config.bonuses[bonus] !== preset.hasBonus(bonus)) {
                this.toggleBonus(bonus);
            }
        }

        this.config.preset = preset;
    }
};

/**
 * Set open
 *
 * @param {Boolean} open
 * @param {String} password
 */
RoomConfigController.prototype.setOpen = function(open, password)
{
    if (this.repository.amIMaster()) {
        var config = this.config,
            controller = this;

        this.repository.setConfigOpen(open, password || null, function (result) {
            config.setOpen(result.open);
            config.setPassword(result.password);
            controller.digestScope();
        });
    }
};

/**
 * Set the host's own password
 *
 * @param {String} password
 */
RoomConfigController.prototype.setPassword = function(password)
{
    this.setOpen(false, password);
};

/**
 * Set the player limit
 *
 * @param {Number|null} maxPlayers
 */
RoomConfigController.prototype.setMaxPlayers = function(maxPlayers)
{
    if (this.repository.amIMaster()) {
        var config = this.config,
            controller = this;

        this.repository.setConfigMaxPlayers(maxPlayers, function (result) {
            config.setMaxPlayers(result.maxPlayers);
            controller.digestScope();
        });
    }
};

/**
 * Set max score
 */
RoomConfigController.prototype.setMaxScore = function(maxScore)
{
    if (this.canSetRules()) {
        var config = this.config;

        this.repository.setConfigMaxScore(maxScore, function (result) {
            config.setMaxScore(result.maxScore);
        });
    }
};

/**
 * Set the look
 *
 * @param {String} look
 */
RoomConfigController.prototype.setLook = function(look)
{
    if (this.repository.amIMaster() && look !== this.config.getLook()) {
        var config = this.config,
            controller = this;

        this.repository.setConfigLook(look, function (result) {
            config.setLook(result.look);
            controller.digestScope();
        });
    }
};

/**
 * Set variable
 */
RoomConfigController.prototype.setMode = function(mode)
{
    if (this.canSetRules() && this.config.mode !== mode) {
        var config = this.config;

        this.repository.setConfigMode(mode, function (result) {
            config.setMode(result.mode);
        });
    }
};

/**
 * Toggle an experiment
 *
 * @param {String} name
 */
RoomConfigController.prototype.toggleExperiment = function(name)
{
    if (this.canSetRules()) {
        var config = this.config;

        this.repository.setConfigExperiment(name, !config.isExperimentOn(name), function (result) {
            if (result.experiments) {
                config.setExperiments(result.experiments);
            }
        });
    }
};

/**
 * Apply a night preset
 *
 * @param {String} name
 */
RoomConfigController.prototype.applyNightPreset = function(name)
{
    if (this.canSetRules() && this.config.nightPresetExists(name)) {
        var config     = this.config,
            repository = this.repository,
            controller = this;

        this.repository.setConfigPreset(name, function (result) {
            if (result.config) {
                repository.applyConfig(config, result.config);
                controller.digestScope();
            }
        });
    }
};

/**
 * Toggle Extended Arcade
 */
RoomConfigController.prototype.toggleArcade = function()
{
    if (this.canSetRules()) {
        var config = this.config;

        this.repository.setConfigArcade(!config.arcade, function (result) {
            config.setArcade(result.arcade);
            config.checkPresets();
        });
    }
};

/**
 * Switch a mode rule on or off
 *
 * @param {String} rule
 */
RoomConfigController.prototype.toggleRule = function(rule)
{
    if (this.config.variableExists(rule) && this.canSetRules()) {
        this.config.setVariable(rule, this.config.isRuleOn(rule) ? 0 : 1);
        this.setVariable(rule);
    }
};

/**
 * Set variable
 *
 * @param {String} variable
 */
RoomConfigController.prototype.setVariable = function(variable)
{
    if (this.config.variableExists(variable) && this.canSetRules()) {
        var config = this.config;

        this.repository.setConfigVariable(variable, this.config.getVariable(variable), function (result) {
            config.setVariable(result.variable, result.value);
        });
    }
};
