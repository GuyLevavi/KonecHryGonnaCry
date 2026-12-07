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
    'To customize your left/right controls, click the [←]/[→] buttons and press any key.',
    'Konec Hry supports gamepads! Connect it, press A, then setup your controls.',
    'Yes, you can play Konec Hry on your smartphone ;)',
    'Click the gear next to the room name to pick a game mode: Battle Royale, Hot Potato, Black Hole or Body Swap.',
    'Turn on Extended Arcade in the room settings for Bomb, Hide, Cheese, Drunk, Closing Walls and Bubbles.',
    'Battle Royale: stay inside the circle. You survive 2 seconds in the storm, not more.',
    'Hot Potato: the bomb drags its carrier towards the nearest curve. Stay out of the blast, it hits bystanders too.',
    'Body Swap: watch the arrows before a swap. Leave the body you\'re giving away in a trap and you get the kill.',
    'Battle Royale: die in the first 30 seconds and you get one redeploy on the zone edge.',
    'You can add multiple players on the same computer.',
    'Green bonuses apply only to you.',
    'Red bonuses target your enemies.',
    'White bonuses affect everyone.',
    'Making a Snail™ is a sure way to win, but other players might hate you for it.',
    'The Enrichment Center regrets to inform you that this next test is impossible. Make no attempt to solve it.'
];
