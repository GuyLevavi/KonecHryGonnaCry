/**
 * RoomRepository
 *
 * @param {SocketCLient} client
 * @param {Account} account
 */
function RoomRepository(client, account)
{
    EventEmitter.call(this);

    this.client      = client;
    this.account     = account;
    this.room        = null;
    this.master      = null;
    this.clients     = new Collection();
    this.playerCache = new Collection();

    this.start            = this.start.bind(this);
    this.onClientAdd      = this.onClientAdd.bind(this);
    this.onClientRemove   = this.onClientRemove.bind(this);
    this.onRoomMaster     = this.onRoomMaster.bind(this);
    this.onJoinRoom       = this.onJoinRoom.bind(this);
    this.onLeaveRoom      = this.onLeaveRoom.bind(this);
    this.onGameStart      = this.onGameStart.bind(this);
    this.onPlayerReady    = this.onPlayerReady.bind(this);
    this.onPlayerColor    = this.onPlayerColor.bind(this);
    this.onPlayerName     = this.onPlayerName.bind(this);
    this.onConfigOpen     = this.onConfigOpen.bind(this);
    this.onConfigMaxScore = this.onConfigMaxScore.bind(this);
    this.onConfigMaxPlayers = this.onConfigMaxPlayers.bind(this);
    this.onRoomClosed     = this.onRoomClosed.bind(this);
    this.onConfigVariable = this.onConfigVariable.bind(this);
    this.onConfigBonus    = this.onConfigBonus.bind(this);
    this.onConfigMode     = this.onConfigMode.bind(this);
    this.onConfigArcade   = this.onConfigArcade.bind(this);
    this.onConfigLook     = this.onConfigLook.bind(this);
    this.onConfigExperiments = this.onConfigExperiments.bind(this);
    this.onConfigAll      = this.onConfigAll.bind(this);
    this.onRankedResult   = this.onRankedResult.bind(this);
    this.onKick           = this.onKick.bind(this);
    this.onVote           = this.onVote.bind(this);
    this.onClientActivity = this.onClientActivity.bind(this);
    this.onPlayerClient   = this.onPlayerClient.bind(this);
    this.onPlayerHeld     = this.onPlayerHeld.bind(this);
    this.forwardEvent     = this.forwardEvent.bind(this);
}

RoomRepository.prototype = Object.create(EventEmitter.prototype);
RoomRepository.prototype.constructor = RoomRepository;

/**
 * Attach events
 */
RoomRepository.prototype.attachEvents = function()
{
    this.client.on('client:add', this.onClientAdd);
    this.client.on('client:remove', this.onClientRemove);
    this.client.on('room:master', this.onRoomMaster);
    this.client.on('room:join', this.onJoinRoom);
    this.client.on('room:leave', this.onLeaveRoom);
    this.client.on('room:game:start', this.onGameStart);
    this.client.on('player:ready', this.onPlayerReady);
    this.client.on('player:color', this.onPlayerColor);
    this.client.on('player:name', this.onPlayerName);
    this.client.on('room:config:open', this.onConfigOpen);
    this.client.on('room:config:max-score', this.onConfigMaxScore);
    this.client.on('room:config:max-players', this.onConfigMaxPlayers);
    this.client.on('room:closed', this.onRoomClosed);
    this.client.on('room:config:variable', this.onConfigVariable);
    this.client.on('room:config:bonus', this.onConfigBonus);
    this.client.on('room:config:mode', this.onConfigMode);
    this.client.on('room:config:arcade', this.onConfigArcade);
    this.client.on('room:config:look', this.onConfigLook);
    this.client.on('room:config:experiments', this.onConfigExperiments);
    this.client.on('room:config:all', this.onConfigAll);
    this.client.on('room:launch:start', this.forwardEvent);
    this.client.on('room:launch:cancel', this.forwardEvent);
    this.client.on('room:kick', this.onKick);
    this.client.on('ranked:result', this.onRankedResult);
    this.client.on('vote:new', this.onVote);
    this.client.on('vote:close', this.onVote);
    this.client.on('client:activity', this.onClientActivity);
    this.client.on('player:client', this.onPlayerClient);
    this.client.on('player:held', this.onPlayerHeld);
    this.client.on('join:request', this.forwardEvent);
    this.client.on('join:close', this.forwardEvent);
    this.client.on('join:answer', this.forwardEvent);
};

/**
 * Attach events
 */
RoomRepository.prototype.detachEvents = function()
{
    this.client.off('client:add', this.onClientAdd);
    this.client.off('client:remove', this.onClientRemove);
    this.client.off('room:master', this.onRoomMaster);
    this.client.off('room:join', this.onJoinRoom);
    this.client.off('room:leave', this.onLeaveRoom);
    this.client.off('room:game:start', this.onGameStart);
    this.client.off('player:ready', this.onPlayerReady);
    this.client.off('player:color', this.onPlayerColor);
    this.client.off('player:name', this.onPlayerName);
    this.client.off('room:config:open', this.onConfigOpen);
    this.client.off('room:config:max-score', this.onConfigMaxScore);
    this.client.off('room:config:max-players', this.onConfigMaxPlayers);
    this.client.off('room:closed', this.onRoomClosed);
    this.client.off('room:config:variable', this.onConfigVariable);
    this.client.off('room:config:bonus', this.onConfigBonus);
    this.client.off('room:config:mode', this.onConfigMode);
    this.client.off('room:config:arcade', this.onConfigArcade);
    this.client.off('room:config:look', this.onConfigLook);
    this.client.off('room:config:experiments', this.onConfigExperiments);
    this.client.off('room:config:all', this.onConfigAll);
    this.client.off('room:launch:start', this.forwardEvent);
    this.client.off('room:launch:cancel', this.forwardEvent);
    this.client.off('room:kick', this.onKick);
    this.client.off('ranked:result', this.onRankedResult);
    this.client.off('vote:new', this.onVote);
    this.client.off('vote:close', this.onVote);
    this.client.off('client:activity', this.onClientActivity);
    this.client.off('player:client', this.onPlayerClient);
    this.client.off('player:held', this.onPlayerHeld);
    this.client.off('join:request', this.forwardEvent);
    this.client.off('join:close', this.forwardEvent);
    this.client.off('join:answer', this.forwardEvent);
};

/**
 * Join room
 *
 * @param {String} name
 * @param {String} password
 * @param {Function} callback
 */
RoomRepository.prototype.join = function(name, password, callback)
{
    var repository = this;

    if (this.room && this.room.name === name) {
        return callback({success: true, room: repository.room});
    }

    this.client.addEvent('room:join', {name: name, password: password, token: this.client.token}, function (result) {
        if (result.success) {
            var clients  = repository.createClients(result.clients),
                master   = clients.getById(result.master),
                room     = repository.createRoom(result.room, clients),
                messages = result.messages.length;

            repository.setRoom(room, clients, master);
            callback({success: true, room: room});

            for (var m = 0; m < messages; m++) {
                repository.client.emit('room:talk', result.messages[m]);
            }

            for (var v = result.votes.length - 1; v >= 0; v--) {
                repository.client.emit('vote:new', result.votes[v]);
            }
        } else {
            callback({
                success: false,
                name: name,
                password: result.password ? true : false,
                error: typeof(result.error) !== 'undefined' ? result.error : 'Unknown error'
            });
        }
    });
};

/**
 * Create clients
 *
 * @param {Array} data
 *
 * @return {return}
 */
RoomRepository.prototype.createClients = function(data)
{
    var clients = new Collection();

    for (var i = data.length - 1; i >= 0; i--) {
        clients.add(new Client(data[i].id, data[i].active));
    }

    return clients;
};

/**
 * Create room rom server data
 *
 * @param {Object} data
 * @param {Collection} clients
 *
 * @return {Room}
 */
RoomRepository.prototype.createRoom = function(data, clients)
{
    var room = new Room(data.name),
        length = data.players.length;

    for (var client, player, i =  0; i < length; i++) {
        client = clients.getById(data.players[i].client);

        if (!client) {
            // A player whose client left: the room keeps their place until they come back
            client = new Client(data.players[i].client, false);
        }

        player = new Player(
            data.players[i].id,
            client,
            data.players[i].name,
            data.players[i].color,
            data.players[i].ready
        );
        player.account = data.players[i].account || null;
        player.held = data.players[i].held ? true : false;

        // Our own players, given back after we left or lost the connection
        if (client.id === this.client.id) {
            player.setLocal(true);
        }

        room.addPlayer(player);
    }

    this.applyConfig(room.config, data.config);
    room.inGame = data.game ? true : false;

    return room;
};

/**
 * Copy a serialized config into a room config
 *
 * @param {RoomConfig} config
 * @param {Object} data
 */
RoomRepository.prototype.applyConfig = function(config, data)
{
    config.setOpen(data.open);
    config.setPassword(data.password);
    config.setMaxScore(data.maxScore);
    config.setMaxPlayers(data.maxPlayers);
    config.setMode(data.mode);
    config.setArcade(data.arcade);
    config.setLook(data.look);
    config.ranked = data.ranked ? true : false;
    config.setExperiments(data.experiments);

    for (var variable in data.variables) {
        if (data.variables.hasOwnProperty(variable)) {
            config.setVariable(variable, data.variables[variable]);
        }
    }

    for (var bonus in data.bonuses) {
        if (data.bonuses.hasOwnProperty(bonus)) {
            config.setBonus(bonus, data.bonuses[bonus]);
        }
    }

    config.checkPresets();
};

/**
 * Set current room
 *
 * @param {Room} room
 * @param {Collection} clients
 * @param {Client} master
 */
RoomRepository.prototype.setRoom = function(room, clients, master)
{
    if (!this.room || !this.room.equal(room)) {
        this.room    = room;
        this.clients = clients;
        this.emit(this.room ? 'room:join': 'room:leave');
        this.setRoomMaster(master);
    }
};

/**
 * Set room master
 *
 * @param {Client} master
 */
RoomRepository.prototype.setRoomMaster = function(master)
{
    if (this.master) {
        this.master.setMaster(false);
    }

    this.master = master;

    if (this.master) {
        this.master.setMaster(true);
    }

    this.emit('room:master', {master: this.master});
};

/**
 * Am I the room master?
 *
 * @return {Boolean}
 */
RoomRepository.prototype.amIMaster = function()
{
    var client = this.clients.getById(this.client.id);

    return client && client.master;
};

/**
 * Add player
 *
 * @param {String} name
 * @param {Function} callback
 */
RoomRepository.prototype.addPlayer = function(name, color, callback)
{
    this.client.addEvent('player:add', {
        name: name.substr(0, Player.prototype.maxLength),
        color: color ? color.substr(0, Player.prototype.colorMaxLength) : null
    }, callback);
};

/**
 * Remove player
 *
 * @param {Player} player
 * @param {Function} callback
 */
RoomRepository.prototype.removePlayer = function(player, callback)
{
    this.client.addEvent('player:remove', {player: player.id}, callback);
};

/**
 * Kick player
 *
 * @param {Player} player
 * @param {Function} callback
 */
RoomRepository.prototype.kickPlayer = function(player, callback)
{
    this.client.addEvent('player:kick', { player: player.id },
        function (result) {
            player.kicked = result.kicked;
            callback(result);
        }
    );
};

/**
 * Leave
 *
 * @param {Function} callback
 */
RoomRepository.prototype.leave = function()
{
    this.client.addEvent('room:leave');
    this.stop();
    this.emit('room:leave');
};

/**
 * Set color
 *
 * @param {Room} room
 * @param {Number} player
 * @param {String} color
 * @param {Function} callback
 */
RoomRepository.prototype.setColor = function(player, color, callback)
{
    this.client.addEvent('room:color', {
        player: player.id,
        color: color.substr(0, Player.prototype.colorMaxLength)
    }, function (result) {
        if (!result.success) {
            console.error('Could not set color %s for player %s', player.color, player.name);
        }
        player.color = result.color;
        callback(result);
    });
};

/**
 * Set name
 *
 * @param {Room} room
 * @param {Number} player
 * @param {String} name
 * @param {Function} callback
 */
RoomRepository.prototype.setName = function(player, name, callback)
{
    name = name.substr(0, Player.prototype.nameMaxLength).trim();

    if (name !== player.name) {
        this.client.addEvent('room:name', {player: player, name: name}, callback);
    }
};

/**
 * Set ready
 *
 * @param {Room} room
 * @param {Number} player
 * @param {Function} callback
 */
RoomRepository.prototype.setReady = function(player, callback)
{
    this.client.addEvent('room:ready', {player: player}, callback);
};

/**
 * Set config open
 *
 * @param {Boolean} open
 * @param {String|null} password Password for a private room, null for a random one
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigOpen = function(open, password, callback)
{
    this.client.addEvent('room:config:open', {open: open ? true : false, password: password}, callback);
};

/**
 * Set config player limit
 *
 * @param {Number|null} maxPlayers
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigMaxPlayers = function(maxPlayers, callback)
{
    this.client.addEvent('room:config:max-players', {maxPlayers: maxPlayers}, callback);
};

/**
 * Set config max score
 *
 * @param {Number} maxScore
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigMaxScore = function(maxScore, callback)
{
    this.client.addEvent('room:config:max-score', {maxScore: parseInt(maxScore, 10)}, callback);
};

/**
 * Set config speed
 *
 * @param {Number} speed
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigVariable = function(variable, value, callback)
{
    this.client.addEvent('room:config:variable', {variable: variable, value: parseFloat(value)}, callback);
};

/**
 * Set config look
 *
 * @param {String} look
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigLook = function(look, callback)
{
    this.client.addEvent('room:config:look', {look: look}, callback);
};

/**
 * Apply a night preset (the server answers with the whole config)
 *
 * @param {String} preset
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigPreset = function(preset, callback)
{
    this.client.addEvent('room:config:preset', {preset: preset}, callback);
};

/**
 * Set config bonus
 *
 * @param {String} bonus
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigMode = function(mode, callback)
{
    this.client.addEvent('room:config:mode', {mode: mode}, callback);
};

/**
 * Turn an experiment on or off
 *
 * @param {String} name
 * @param {Boolean} enabled
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigExperiment = function(name, enabled, callback)
{
    this.client.addEvent('room:config:experiment', {name: name, enabled: enabled ? true : false}, callback);
};

/**
 * Set config Extended Arcade
 *
 * @param {Boolean} arcade
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigArcade = function(arcade, callback)
{
    this.client.addEvent('room:config:arcade', {arcade: arcade ? true : false}, callback);
};

/**
 * Set config bonus
 *
 * @param {String} bonus
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigBonus = function(bonus, callback)
{
    this.client.addEvent('room:config:bonus', {bonus: bonus}, callback);
};

/**
 * Make the room ranked, or casual again
 *
 * @param {Boolean} ranked
 * @param {Function} callback
 */
RoomRepository.prototype.setConfigRanked = function(ranked, callback)
{
    this.client.addEvent('room:config:ranked', {ranked: ranked ? true : false}, callback);
};

/**
 * Launch
 */
RoomRepository.prototype.launch = function()
{
    this.client.addEvent('room:launch');
};

// EVENTS:

/**
 * On the ratings after a ranked match
 *
 * @param {Event} e
 */
RoomRepository.prototype.onRankedResult = function(e)
{
    var results = e.detail || [], player, i;

    for (i = 0; i < results.length; i++) {
        player = this.room ? this.room.players.getById(results[i].player) : null;

        if (player) {
            player.account      = results[i].account;
            player.ratingChange = results[i].change;

            if (player.local) {
                this.account.update(results[i].account);
            }
        }
    }
};

/**
 * On client add
 *
 * @param {Object} e
 */
RoomRepository.prototype.onClientAdd = function(e)
{
    var id = e.detail && typeof(e.detail) === 'object' ? (e.detail.client ? e.detail.client.id : e.detail.id) : e.detail;

    if (typeof(id) !== 'undefined' && id !== null && !this.clients.getById(id)) {
        this.clients.add(new Client(id));
    }
};

/**
 * On a player back with a new client (they left, or lost the connection, and came back)
 *
 * @param {Event} e
 */
RoomRepository.prototype.onPlayerClient = function(e)
{
    var player = this.room ? this.room.players.getById(e.detail.player) : null,
        client = this.clients.getById(e.detail.client);

    if (!player) { return; }

    if (!client) {
        client = new Client(e.detail.client);
        this.clients.add(client);
    }

    if (player.client) {
        player.client.players.remove(player);
    }

    player.client   = client;
    player.held     = false;
    player.position = client.id + '-' + player.id;
    client.players.add(player);

    this.emit('player:held', {player: player});
};

/**
 * On a player kept for a client that left during the game
 *
 * @param {Event} e
 */
RoomRepository.prototype.onPlayerHeld = function(e)
{
    var player = this.room ? this.room.players.getById(e.detail.player) : null;

    if (player) {
        player.held = e.detail.held ? true : false;
        this.emit('player:held', {player: player});
    }
};

/**
 * Ask the host to join the game in progress
 *
 * @param {String} name
 * @param {String} color
 * @param {Function} callback
 */
RoomRepository.prototype.askToJoin = function(name, color, callback)
{
    this.addPlayer(name, color, callback);
};

/**
 * Answer someone who asks to join the game (host only)
 *
 * @param {Number} id
 * @param {Boolean} accept
 * @param {Function} callback
 */
RoomRepository.prototype.answerJoin = function(id, accept, callback)
{
    this.client.addEvent('room:join:answer', {id: id, accept: accept ? true : false}, callback || function () {});
};

/**
 * Stop the game in progress and bring everyone back to the room (host only)
 *
 * @param {Function} callback
 */
RoomRepository.prototype.stopGame = function(callback)
{
    this.client.addEvent('room:game:stop', null, callback || function () {});
};

/**
 * Close the room for everyone (host only)
 */
RoomRepository.prototype.closeRoom = function()
{
    this.client.addEvent('room:close', null, function () {});
};

/**
 * Invite link to this room (with the password of a private room)
 *
 * @return {String}
 */
RoomRepository.prototype.getInviteLink = function()
{
    if (!this.room) { return null; }

    var link = window.location.origin + window.location.pathname + '#' + this.room.getUrl();

    if (!this.room.config.open && this.room.config.password) {
        link += '?password=' + encodeURIComponent(this.room.config.password);
    }

    return link;
};

/**
 * On client remove
 *
 * @param {Object} e
 */
RoomRepository.prototype.onClientRemove = function(e)
{
    this.clients.removeById(e.detail);
};

/**
 * On join room
 *
 * @param {Event} e
 *
 * @return {Boolean}
 */
RoomRepository.prototype.onJoinRoom = function(e)
{
    var data   = e.detail,
        client = this.clients.getById(data.player.client),
        player;

    if (!this.room || this.room.players.getById(data.player.id)) { return; }

    if (!client) {
        client = new Client(data.player.client);
        this.clients.add(client);
    }

    player = new Player(
        data.player.id,
        client,
        data.player.name,
        data.player.color,
        data.player.ready
    );
    player.account = data.player.account || null;

    if (client.id === this.client.id) {
        player.setLocal(true);
    }

    if (this.room.addPlayer(player)) {
        this.emit('player:join', {player: player});
    }
};

/**
 * On leave room
 *
 * @param {Event} e
 *
 * @return {Boolean}
 */
RoomRepository.prototype.onLeaveRoom = function(e)
{
    var player = this.room.players.getById(e.detail.player);

    if (player && this.room.removePlayer(player)) {
        this.playerCache.add(player);
        this.emit('player:leave', {player: player});
    }
};

/**
 * On client changes activity
 *
 * @param {Event} e
 *
 * @return {Boolean}
 */
RoomRepository.prototype.onClientActivity = function(e)
{
    var client = this.clients.getById(e.detail.client);

    if (client) {
        client.active = e.detail.active;
        this.emit('client:activity', {client: client, active: client.active});
    }
};

/**
 * On player change color
 *
 * @param {Event} e
 */
RoomRepository.prototype.onPlayerColor = function(e)
{
    var data = e.detail,
        player = this.room.players.getById(data.player);

    if (player) {
        player.setColor(data.color);
        this.emit('player:color', {player: player});
    }
};

/**
 * On player change name
 *
 * @param {Event} e
 */
RoomRepository.prototype.onPlayerName = function(e)
{
    var data = e.detail,
        player = this.room.players.getById(data.player);

    if (player) {
        player.setName(data.name);
        this.emit('player:name', {player: player});
    }
};

/**
 * On player toggle ready
 *
 * @param {Event} e
 */
RoomRepository.prototype.onPlayerReady = function(e)
{
    var data = e.detail,
        player = this.room.players.getById(data.player);

    if (player) {
        player.toggleReady(data.ready);
        this.emit('player:ready', {player: player});
    }
};

/**
 * On game master
 *
 * @param {Event} e
 */
RoomRepository.prototype.onRoomMaster = function(e)
{
    var master = this.clients.getById(e.detail.client);

    if (master) {
        this.setRoomMaster(master);
    }
};

/**
 * On config open
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigOpen = function(e)
{
    var data = e.detail;

    // With a name, it's news for the room list: maybe about another room
    if (!this.room || typeof(data.name) !== 'undefined') { return; }

    this.room.config.setOpen(data.open);
    this.room.config.setPassword(data.password);

    this.emit('room:config:open', {open: data.open, password: data.password});
};

/**
 * On config player limit
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigMaxPlayers = function(e)
{
    this.room.config.setMaxPlayers(e.detail.maxPlayers);
    this.emit('config:max-players', {maxPlayers: e.detail.maxPlayers});
};

/**
 * On the room closed (by the host, or because everyone was away)
 *
 * @param {Event} e
 */
RoomRepository.prototype.onRoomClosed = function(e)
{
    this.emit('room:closed', e.detail);
    this.stop();
};

/**
 * On config max score
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigMaxScore = function(e)
{
    var data = e.detail;

    this.room.config.setMaxScore(data.maxScore);
    this.emit('config:max-score', {maxScore: data.maxScore});
};

/**
 * On config variable
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigVariable = function(e)
{
    var data = e.detail;

    this.room.config.setVariable(data.variable, data.value);
    this.emit('config:variable', {variable: data.variable, value: data.value});
};

/**
 * On config look
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigLook = function(e)
{
    this.room.config.setLook(e.detail.look);
    this.emit('config:look', {look: e.detail.look});
};

/**
 * On whole config (after a night preset)
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigAll = function(e)
{
    if (this.room && e.detail && e.detail.config) {
        this.applyConfig(this.room.config, e.detail.config);
        this.emit('config:all', {});
    }
};

/**
 * On config bonus
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigMode = function(e)
{
    this.room.config.setMode(e.detail.mode);
    this.emit('config:mode', {mode: e.detail.mode});
};

/**
 * On config experiments
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigExperiments = function(e)
{
    this.room.config.setExperiments(e.detail.experiments);
    this.emit('config:experiments', {experiments: e.detail.experiments});
};

/**
 * On config Extended Arcade
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigArcade = function(e)
{
    this.room.config.setArcade(e.detail.arcade);
    this.room.config.checkPresets();
    this.emit('config:arcade', {arcade: e.detail.arcade});
};

/**
 * On config bonus
 *
 * @param {Event} e
 */
RoomRepository.prototype.onConfigBonus = function(e)
{
    var data = e.detail;

    this.room.config.setBonus(data.bonus, data.enabled);
    this.emit('config:bonus', {bonus: data.bonus, enabled: data.enabled});
};

/**
 * On room game start
 *
 * @param {Event} e
 */
RoomRepository.prototype.onGameStart = function(e)
{
    if (!this.room) { return; }

    this.room.inGame = true;

    for (var i = this.room.players.items.length - 1; i >= 0; i--) {
        this.room.players.items[i].ratingChange = null;
    }

    this.room.newGame();
    this.emit('room:game:start');
};

/**
 * On vote
 *
 * @param {Event} e
 */
RoomRepository.prototype.onVote = function(e)
{
    var player = this.room.players.getById(e.detail.target);

    if (!player) {
        player = this.playerCache.getById(e.detail.target);
    }

    if (player) {
        player.vote = e.type === 'vote:new';
        this.emit(e.type, {target: player, result: e.detail.result});
    }
};

/**
 * On kick
 *
 * @param {Event} e
 */
RoomRepository.prototype.onKick = function(e)
{
    var player = this.room.players.getById(e.detail);

    if (!player) {
        player = this.playerCache.getById(e.detail);
    }

    if (player) {
        this.emit(e.type, player);
    }
};

/**
 * Forward event
 *
 * @param {Event} e
 */
RoomRepository.prototype.forwardEvent = function(e)
{
    this.emit(e.type, e.detail);
};

/**
 * Start
 */
RoomRepository.prototype.start = function()
{
    if (this.client.connected) {
        this.attachEvents();
    } else {
        this.client.on('connected', this.start);
    }
};

/**
 * Pause
 */
RoomRepository.prototype.stop = function()
{
    this.detachEvents();
    this.playerCache.clear();
    this.setRoom(null, new Collection(), null);
};
