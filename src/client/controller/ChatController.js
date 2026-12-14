/**
 * Chat Controller
 *
 * @param {Object} $scope
 * @param {Chat} chat
 */
function ChatController($scope, chat)
{
    AbstractController.call(this, $scope);

    this.chat   = chat;

    this.onLoaded = this.onLoaded.bind(this);
    this.mute     = this.mute.bind(this);
    this.toggleChat = this.toggleChat.bind(this);

    this.$scope.onLoaded       = this.onLoaded;
    this.$scope.mute           = this.mute;
    this.$scope.toggleChat     = this.toggleChat;
    this.$scope.chatHidden     = this.isChatHidden();
    this.$scope.messages       = this.chat.messages.items;
    this.$scope.currentMessage = this.chat.message;
    this.$scope.submitTalk     = this.chat.talk;

    this.chat.on('message', this.digestScope);
    this.chat.on('filtered', this.digestScope);
}

ChatController.prototype = Object.create(AbstractController.prototype);
ChatController.prototype.constructor = ChatController;

/**
 * On chat DOM element loaded
 */
ChatController.prototype.onLoaded = function ()
{
    this.chat.setElement(document.getElementById('chat-feed'));
    this.applyChatHidden();
};

/**
 * Mute client from the given message
 *
 * @param {MessagePlayer} message
 */
ChatController.prototype.mute = function (message)
{
    if (this.chat.toggleMute(message.client)) {
        this.chat.addMessage(new MessageMute(message.client, message.player));
    } else {
        this.chat.removeMessage(message);
    }

    this.digestScope();
};

/**
 * Chat hidden in game? (remembered on this browser)
 *
 * @return {Boolean}
 */
ChatController.prototype.isChatHidden = function ()
{
    try {
        return window.localStorage.getItem('konec-hry:chat-hidden') === '1';
    } catch (e) {
        return false;
    }
};

/**
 * Show or hide the chat in game
 */
ChatController.prototype.toggleChat = function ()
{
    var hidden = !this.$scope.chatHidden;

    this.$scope.chatHidden = hidden;

    try {
        window.localStorage.setItem('konec-hry:chat-hidden', hidden ? '1' : '0');
    } catch (e) {
        // No storage (private mode): just not remembered
    }

    this.applyChatHidden();

    if (!hidden) {
        this.chat.scrollDown();
    }
};

/**
 * Put the chat-hidden class on the game screen
 */
ChatController.prototype.applyChatHidden = function ()
{
    var wrapper = document.getElementById('game-wrapper');

    if (wrapper) {
        wrapper.classList.toggle('chat-hidden', this.$scope.chatHidden);
    }
};
