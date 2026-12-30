/**
 * Server
 */
function Server(config)
{
    EventEmitter.call(this);

    this.config  = config;
    this.app     = express();
    this.server  = new http.Server(this.app);
    this.clients = new Collection([], 'id', true);

    this.sso             = config.sso || null;
    this.ranking         = config.ranking || null;
    this.roomRepository  = new RoomRepository(this.ranking);
    this.roomsController = new RoomsController(this.roomRepository);

    this.authorizationHandler  = this.authorizationHandler.bind(this);
    this.onSocketConnection    = this.onSocketConnection.bind(this);
    this.onSocketDisconnection = this.onSocketDisconnection.bind(this);
    this.onError               = this.onError.bind(this);

    this.attachAccounts();
    this.app.use(express['static']('web'));

    this.server.on('error', this.onError);
    this.server.on('upgrade', this.authorizationHandler);
    this.server.listen(config.port);

    console.info('Listening on port %s', config.port);
}

Server.prototype = Object.create(EventEmitter.prototype);
Server.prototype.constructor = Server;

/**
 * Sign-in pages, who am I, leaderboards and private stats
 */
Server.prototype.attachAccounts = function()
{
    var sso = this.sso, ranking = this.ranking;

    if (sso) {
        sso.attach(this.app);
    }

    this.app.get('/auth/me', function (request, response) {
        var account = sso ? sso.getAccount(request) : null;

        response.set('Cache-Control', 'no-store');
        response.json({
            enabled: sso ? true : false,
            account: account ? (ranking ? ranking.describe(account) : {name: account.name}) : null
        });
    });

    this.app.get('/api/leaderboard', function (request, response) {
        var account = sso ? sso.getAccount(request) : null,
            ranked  = request.query.type !== 'casual';

        response.set('Cache-Control', 'no-store');
        response.json({players: ranking ? ranking.getLeaderboard(ranked, account ? account.key : null) : []});
    });

    // Private: whose stats these are comes from the sign-in, there is no way to ask for someone else's
    this.app.get('/api/me/stats', function (request, response) {
        var account = sso ? sso.getAccount(request) : null;

        response.set('Cache-Control', 'no-store');

        if (!account || !ranking) {
            return response.status(401).json({error: 'Sign in to see your stats.'});
        }

        response.json(ranking.getPrivateStats(account.key));
    });
};

/**
 * Authorization Handler
 *
 * @param {Object} request
 * @param {Object} socket
 * @param {Buffer} body
 */
Server.prototype.authorizationHandler = function(request, socket, head)
{
    if (!WebSocket.isWebSocket(request)) {
        return socket.end();
    }

    var websocket = new WebSocket(request, socket, head, ['websocket'], {ping: 30}),
        ip = request.headers['x-real-ip'] || request.socket.remoteAddress;

    return this.onSocketConnection(websocket, ip, this.sso ? this.sso.getSocketAccount(request) : null);
};

/**
 * On socket connection
 *
 * @param {Socket} socket
 * @param {String} ip
 * @param {Object|null} account Who signed in, null for a guest
 */
Server.prototype.onSocketConnection = function(socket, ip, account)
{
    var client = new SocketClient(socket, 1, ip);

    client.account = account || null;
    this.clients.add(client);

    client.on('close', this.onSocketDisconnection);
    this.roomsController.attach(client);
    this.emit('client', client);

    console.info('Client %s connected.', client.id);
};

/**
 * On socket connection
 *
 * @param {SocketClient} client
 */
Server.prototype.onSocketDisconnection = function(client)
{
    console.info('Client %s disconnected.', client.id);

    this.clients.remove(client);
};

/**
 * On error
 *
 * @param {Error} error
 */
Server.prototype.onError = function(error)
{
    console.error('Server Error:', error.stack);
};
