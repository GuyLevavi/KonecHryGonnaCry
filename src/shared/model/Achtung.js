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
    // Line drawn before the round starts, to show where each curve is heading (px)
    leadIn: 12,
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
