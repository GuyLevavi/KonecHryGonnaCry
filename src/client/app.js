var curvytronApp = angular.module('curvytronApp', ['ngRoute', 'ngCookies', 'colorpicker.module']),
    gamepadListener = new GamepadListener({analog: false, deadZone: 0.4});

curvytronApp.service('SocketClient', SocketClient);
curvytronApp.service('Account', Account);
curvytronApp.service('Profile', ['$rootScope', Profile]);
curvytronApp.service('SoundManager', ['Profile', SoundManager]);
curvytronApp.service('ActivityWatcher', ['SocketClient', ActivityWatcher]);
curvytronApp.service('RoomRepository', ['SocketClient', 'Account', RoomRepository]);
curvytronApp.service('GameRepository', ['SocketClient', 'RoomRepository', 'SoundManager', 'Profile', GameRepository]);
curvytronApp.service('Chat', ['SocketClient', 'RoomRepository', Chat]);
curvytronApp.service('Radio', ['Profile', Radio]);
curvytronApp.service('Notifier', ['SoundManager', 'ActivityWatcher', Notifier]);
curvytronApp.service('Analyser', ['$rootScope', Analyser]);

curvytronApp.controller(
    'CurvytronController',
    ['$scope', '$window', '$location', 'Profile', 'Analyser', 'ActivityWatcher', 'SocketClient', CurvytronController]
);

curvytronApp.controller(
    'RoomsController',
    ['$scope', '$location', 'SocketClient', RoomsController]
);
curvytronApp.controller(
    'RoomController',
    ['$scope', '$routeParams', '$location', 'SocketClient', 'RoomRepository', 'Profile', 'Chat', 'Notifier', 'Account', RoomController]
);
curvytronApp.controller(
    'RoomConfigController',
    ['$scope', 'RoomRepository', 'Account', RoomConfigController]
);
curvytronApp.controller(
    'GameController',
    ['$scope', '$routeParams', '$location', 'SocketClient', 'GameRepository', 'Chat', 'Radio', 'SoundManager', 'Profile', GameController]
);
curvytronApp.controller(
    'ChatController',
    ['$scope', 'Chat', ChatController]
);
curvytronApp.controller(
    'PlayerListController',
    ['$scope', '$element', 'SocketClient', PlayerListController]
);
curvytronApp.controller(
    'RoundController',
    ['$scope', 'GameRepository', 'Notifier', RoundController]
);
curvytronApp.controller(
    'MetricController',
    ['$scope', 'SocketClient', MetricController]
);
curvytronApp.controller(
    'WaitingController',
    ['$scope', 'SocketClient', WaitingController]
);
curvytronApp.controller(
    'KillLogController',
    ['$scope', '$interpolate', 'SocketClient', KillLogController]
);
curvytronApp.controller(
    'ProfileController',
    ['$scope', 'Profile', 'Radio', 'SoundManager', ProfileController]
);

curvytronApp.controller(
    'AccountController',
    ['$scope', 'Account', AccountController]
);
curvytronApp.controller(
    'StatsController',
    ['$scope', 'Account', StatsController]
);

curvytronApp.config(['$routeProvider', '$locationProvider', function($routeProvider, $locationProvider) {
    //$locationProvider.html5Mode(true);
    $locationProvider.hashPrefix('');
    $routeProvider
        .when('/', {
            templateUrl: 'js/views/rooms/list.html',
            controller: 'RoomsController'
        })
        .when('/about', {
            templateUrl: 'js/views/pages/about.html'
        })
        .when('/stats', {
            templateUrl: 'js/views/stats/stats.html',
            controller: 'StatsController'
        })
        .when('/room/:name', {
            templateUrl: 'js/views/rooms/detail.html',
            controller: 'RoomController',
            reloadOnSearch: false
        })
        .when('/game/:name', {
            templateUrl: 'js/views/game/play.html',
            controller: 'GameController'
        })
        .otherwise({
            redirectTo: '/'
        });
}]);
