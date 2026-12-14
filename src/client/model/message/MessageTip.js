/**
 * Tip message
 */
function MessageTip()
{
    Message.call(this);

    this.content = this.tips[Math.floor(Math.random() * this.tips.length)];
}

MessageTip.prototype = Object.create(Message.prototype);
MessageTip.prototype.constructor = MessageTip;

/**
 * Message type
 *
 * @type {String}
 */
MessageTip.prototype.type = 'tip';

/**
 * Default icon
 *
 * @type {String}
 */
MessageTip.prototype.icon = 'icon-megaphone';

/**
 * Tips
 *
 * @type {Array}
 */
MessageTip.prototype.tips = [
    // How to play
    'To set your keys, click either key button, then press your left key and then your right key.',
    'You can add more players on the same keyboard. Pick keys far apart and keep your elbows to yourselves.',
    'Gamepads work too: connect one, press A, then set your keys.',
    'Yes, you can play Konec Hry on your smartphone ;)',
    'Every death gives +1 to every curve still alive. Surviving is scoring.',
    'The goal is 10 points per opponent, and you need a 2 point lead to win.',
    'The gaps in your line are on purpose. Squeeze through someone else\'s gap to escape.',
    'Green power-ups are for you, red ones hit everybody else, grey ones change the whole field.',
    'Yellow head turned blue? You picked up Reverse: left is right and right is left.',
    'A square head turns in right angles. Plan your corners.',
    'When the border blinks, the walls are open: fly through and come out on the other side.',
    'The eraser wipes every line off the field. Boxed in? Pray for one.',
    'The ? power-up is a surprise, even for us.',
    'A blinking head can go through walls, but only its owner can.',
    // Achtung trivia
    'Achtung, die Kurve! is German for "Watch out, the curve!".',
    'Achtung, die Kurve! started as a DOS game in 1995, made in the Czech Republic.',
    '"Konec hry" is Czech for "game over".',
    'Back home in Czech the game is called Zatáčka: "the bend".',
    'The Flash remake, Curve Fever, ran at 25 frames a second. We run 60, at the same speed.',
    // Silly
    'Making a Snail™ is a sure way to win, but other players might hate you for it.',
    'Statistically, the player who says "watch this" dies next.',
    'Turning left forever is a strategy. It is not a good one.',
    'No curves were harmed in the making of this round. Several were embarrassed.',
    'Crashing into your own line counts. The scoreboard never forgets.',
    'The Enrichment Center regrets to inform you that this next test is impossible. Make no attempt to solve it.'
];
