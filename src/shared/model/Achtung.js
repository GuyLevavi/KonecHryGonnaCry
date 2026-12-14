/**
 * Achtung, die Kurve! (the smooth Flash version, Curve Fever 1 v1.02, 2010): the original numbers.
 *
 * Read from the game's own ActionScript (curvefever.swf, decompiled with JPEXS):
 * the curve class sets speed 90, turn radius 35, line width 6, holes after 100 to 200 px of line
 * and 15 px long, and a 12 px lead-in; the game class gives +1 to every living curve at each death,
 * sets the goal to (players - 1) * 10 and makes you win by 2; the field is a 760 x 760 black square
 * inside a 4 px yellow border, the stage runs at 25 frames a second and each head is a yellow dot
 * as wide as the line.
 *
 * Distances are in Flash pixels. Map units are Curvytron's: the curve keeps Curvytron's 16 units a
 * second, so one Flash pixel is 16/90 of a unit and every other number scales with it.
 *
 * @type {Object}
 */
var Achtung = {
    // Flash stage frame rate: one curve step per frame
    fps: 25,
    // Curve speed (px/s)
    speed: 90,
    // Turning circle radius (px): the curve turns speed / radius radians a second
    turnRadius: 35,
    // Line width (px)
    lineWidth: 6,
    // Line drawn after a hole before the next one can start (px)
    holeMinGap: 100,
    // After that, each pixel has a 1 in (holeMaxGap - holeMinGap) chance to start a hole
    holeMaxGap: 200,
    // Hole length (px) at the normal line width; the Thick power-up doubles both
    holeLength: 15,
    // Line drawn before the round starts, to show where each curve is heading (px).
    // The Flash game draws 12 px, too short to see well, so this is longer
    leadIn: 40,
    // Field size (px), square
    field: 760,
    // Yellow border around the field (px)
    border: 4,
    // Spawn: at least two turning circles from every wall (px)
    spawnMargin: 70,
    // Goal: this many points per opponent
    pointsPerOpponent: 10,
    // Lead needed to win once the goal is reached
    winLead: 2,
    // Power-ups (arcade): pickup radius (px), and the "more power-ups" spawn multiplier
    powerUpRadius: 20,
    morePowerUps: 4,
    // The 15 power-ups, in the order of the Flash power-up manager. Each frame, each one spawns with
    // a 1 in (chance * fps) chance (so on average once every `chance` seconds), and lasts `duration`
    // seconds once picked up.
    powerUps: [
        {bonus: 'BonusSelfFlashFast', chance: 70, duration: 3},
        {bonus: 'BonusSelfFlashSlow', chance: 70, duration: 10},
        {bonus: 'BonusSelfFlashThin', chance: 70, duration: 15},
        {bonus: 'BonusSelfFlashGhost', chance: 70, duration: 5},
        {bonus: 'BonusSelfFlashTunnel', chance: 70, duration: 15},
        {bonus: 'BonusEnemyFlashSlow', chance: 70, duration: 5},
        {bonus: 'BonusEnemyFlashThick', chance: 50, duration: 7.5},
        {bonus: 'BonusEnemyFlashReverse', chance: 80, duration: 5},
        {bonus: 'BonusGameFlashBorderless', chance: 70, duration: 10},
        {bonus: 'BonusGameFlashClear', chance: 80, duration: 0},
        {bonus: 'BonusSelfFlashSquare', chance: 70, duration: 15},
        {bonus: 'BonusEnemyFlashSquare', chance: 70, duration: 7.5},
        {bonus: 'BonusEnemyFlashFast', chance: 70, duration: 3},
        {bonus: 'BonusSelfFlashRandom', chance: 80, duration: 0},
        {bonus: 'BonusGameFlashMore', chance: 80, duration: 5}
    ],
    // Speed power-ups double or halve the speed, and widen or tighten the turning circle by 1.5
    speedFactor: 2,
    turnFactor: 1.5,
    // Colors
    headColor: '#ffff00',
    borderColor: '#ffff00',
    backgroundColor: '#000000',
    // The six curves of the original, in order
    players: [
        {name: 'Fred', color: '#ff0000'},
        {name: 'Greenlee', color: '#00ff00'},
        {name: 'Pinkney', color: '#ff00ff'},
        {name: 'Bluebell', color: '#00ffff'},
        {name: 'Willem', color: '#ff8000'},
        {name: 'Greydon', color: '#cccccc'}
    ]
};

/**
 * Map units per Flash pixel
 *
 * @type {Number}
 */
Achtung.unit = 16 / Achtung.speed;

/**
 * Flash pixels to map units
 *
 * @param {Number} px
 *
 * @return {Number}
 */
Achtung.toUnits = function(px)
{
    return px * Achtung.unit;
};

/**
 * Flash power-up by bonus name
 *
 * @param {String} bonus
 *
 * @return {Object|null}
 */
Achtung.getPowerUp = function(bonus)
{
    for (var i = 0; i < Achtung.powerUps.length; i++) {
        if (Achtung.powerUps[i].bonus === bonus) {
            return Achtung.powerUps[i];
        }
    }

    return null;
};

/**
 * Give a bonus class the Flash power-up's pickup radius, spawn chance and duration
 *
 * @param {Function} BonusClass
 * @param {String} name
 */
Achtung.powerUp = function(BonusClass, name)
{
    var powerUp = Achtung.getPowerUp(name);

    BonusClass.prototype.radius   = Achtung.toUnits(Achtung.powerUpRadius);
    BonusClass.prototype.chance   = powerUp.chance;
    BonusClass.prototype.duration = powerUp.duration * 1000;
};
