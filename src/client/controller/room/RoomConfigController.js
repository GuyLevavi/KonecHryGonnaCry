/**
 * Room Controller
 *
 * @param {Object} $scope
 * @param {RoomRepository} RoomRepository
 */
function RoomConfigController($scope, repository)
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
    this.setVariable  = this.setVariable.bind(this);
    this.setMode      = this.setMode.bind(this);
    this.toggleArcade = this.toggleArcade.bind(this);
    this.toggleOg     = this.toggleOg.bind(this);
    this.togglePlanet = this.togglePlanet.bind(this);
    this.toggleExperiment = this.toggleExperiment.bind(this);
    this.applyNightPreset = this.applyNightPreset.bind(this);
    this.toggleRule   = this.toggleRule.bind(this);

    // Hydrating scope
    this.$scope.toggleBonus  = this.toggleBonus;
    this.$scope.togglePreset = this.togglePreset;
    this.$scope.setOpen      = this.setOpen;
    this.$scope.setMaxScore  = this.setMaxScore;
    this.$scope.setVariable  = this.setVariable;
    this.$scope.setMode      = this.setMode;
    this.$scope.toggleArcade = this.toggleArcade;
    this.$scope.toggleOg     = this.toggleOg;
    this.$scope.togglePlanet = this.togglePlanet;
    this.$scope.toggleExperiment = this.toggleExperiment;
    this.$scope.applyNightPreset = this.applyNightPreset;
    this.$scope.toggleRule   = this.toggleRule;

    this.repository.on('config:open', this.digestScope);
    this.repository.on('config:max-score', this.digestScope);
    this.repository.on('config:variable', this.digestScope);
    this.repository.on('config:bonus', this.digestScope);
    this.repository.on('config:mode', this.digestScope);
    this.repository.on('config:arcade', this.digestScope);
    this.repository.on('config:og', this.digestScope);
    this.repository.on('config:planet', this.digestScope);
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
 * Toggle bonus
 *
 * @param {String} bonus
 */
RoomConfigController.prototype.toggleBonus = function(bonus)
{
    if (this.config.bonusExists(bonus) && this.repository.amIMaster()) {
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
    if (this.repository.amIMaster()) {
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
 */
RoomConfigController.prototype.setOpen = function(open)
{
    if (this.repository.amIMaster()) {
        var config = this.config;

        this.repository.setConfigOpen(open, function (result) {
            config.setOpen(result.open);
            config.setPassword(result.password);
        });
    }
};

/**
 * Set max score
 */
RoomConfigController.prototype.setMaxScore = function(maxScore)
{
    if (this.repository.amIMaster()) {
        var config = this.config;

        this.repository.setConfigMaxScore(maxScore, function (result) {
            config.setMaxScore(result.maxScore);
        });
    }
};

/**
 * Toggle the OG look
 */
RoomConfigController.prototype.toggleOg = function()
{
    if (this.repository.amIMaster()) {
        var config = this.config,
            controller = this;

        this.repository.setConfigOg(!config.og, function (result) {
            config.setOg(result.og);
            controller.digestScope();
        });
    }
};

/**
 * Toggle the world: Planet or flat
 */
RoomConfigController.prototype.togglePlanet = function()
{
    if (this.repository.amIMaster()) {
        var config = this.config,
            controller = this;

        this.repository.setConfigPlanet(!config.planet, function (result) {
            config.setPlanet(result.planet);
            controller.digestScope();
        });
    }
};

/**
 * Set variable
 */
RoomConfigController.prototype.setMode = function(mode)
{
    if (this.repository.amIMaster() && this.config.mode !== mode) {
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
    if (this.repository.amIMaster()) {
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
    if (this.repository.amIMaster() && this.config.nightPresetExists(name)) {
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
    if (this.repository.amIMaster()) {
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
    if (this.config.variableExists(rule) && this.repository.amIMaster()) {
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
    if (this.config.variableExists(variable) && this.repository.amIMaster()) {
        var config = this.config;

        this.repository.setConfigVariable(variable, this.config.getVariable(variable), function (result) {
            config.setVariable(result.variable, result.value);
        });
    }
};
