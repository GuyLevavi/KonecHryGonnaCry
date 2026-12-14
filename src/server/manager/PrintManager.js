/**
 * Print Manager
 *
 * @param {Avatar} avatar
 */
function PrintManager(avatar)
{
    this.avatar   = avatar;
    this.active   = false;
    this.lastX    = 0;
    this.lastY    = 0;
    this.distance = 0;
    this.holeFactor = 1;

    this.start = this.start.bind(this);
}

/**
 * Line drawn after a hole before the next one can start (Achtung: 100 px)
 *
 * @type {Number}
 */
PrintManager.prototype.minPrintDistance = Achtung.toUnits(Achtung.holeMinGap);

/**
 * After that, a hole starts on average every this much more line (Achtung: 1 in 100 px chance per px)
 *
 * @type {Number}
 */
PrintManager.prototype.holeChanceDistance = Achtung.toUnits(Achtung.holeMaxGap - Achtung.holeMinGap);

/**
 * Hole length per unit of line width. Achtung leaves a 15 px gap in a 6 px line; trail ends are round
 * here, so the head travels the gap plus one line width.
 *
 * @type {Number}
 */
PrintManager.prototype.holePerWidth = (Achtung.holeLength + Achtung.lineWidth) / Achtung.lineWidth;

/**
 * Toggle print
 */
PrintManager.prototype.togglePrinting = function()
{
    if (this.avatar.printing && !(this.holeFactor > 0)) {
        // "No holes": keep printing
        this.distance = this.getRandomDistance();
        return;
    }

    this.setPrinting(!this.avatar.printing);
};

/**
 * Set print
 */
PrintManager.prototype.setPrinting = function(printing)
{
    this.avatar.setPrinting(printing);
    this.distance = this.getRandomDistance();
};

/**
 * Get random printing time
 *
 * @return {Number}
 */
PrintManager.prototype.getRandomDistance = function()
{
    if (this.avatar.printing) {
        // Achtung: no hole for 100 px, then a 1 in 100 chance every px (mean line between holes: 200 px)
        return this.minPrintDistance - Math.log(1 - Math.random()) * this.holeChanceDistance;
    }

    // The hole scales with the line: a thicker line leaves a longer hole, a thinner one a shorter hole
    return this.holePerWidth * this.avatar.radius * 2 * this.holeFactor;
};

/**
 * Start
 */
PrintManager.prototype.start = function()
{
    if (!this.active) {
        this.active = true;
        this.lastX  = this.avatar.x;
        this.lastY  = this.avatar.y;
        this.setPrinting(true);
    }
};

/**
 * Stop
 */
PrintManager.prototype.stop = function()
{
    if (this.active) {
        this.active = false;
        this.setPrinting(false);
        this.clear();
    }
};

/**
 * The curve moved without travelling (through an open wall): measure from there
 *
 * @param {Number} x
 * @param {Number} y
 */
PrintManager.prototype.moveTo = function(x, y)
{
    this.lastX = x;
    this.lastY = y;
};

/**
 * Test
 */
PrintManager.prototype.test = function()
{
    if (this.active) {
        this.distance -= this.getDistance(this.lastX, this.lastY, this.avatar.x, this.avatar.y);

        this.lastX = this.avatar.x;
        this.lastY = this.avatar.y;

        if (this.distance <= 0) {
            this.togglePrinting();
        }
    }

};

/**
 * Get distance
 *
 * @param {Number} fromX
 * @param {Number} fromY
 * @param {Number} toX
 * @param {Number} toY
 *
 * @return {Number}
 */
PrintManager.prototype.getDistance = function(fromX, fromY, toX, toY)
{
    return Math.sqrt(Math.pow(fromX - toX, 2) + Math.pow(fromY - toY, 2));
};

/**
 * Clear
 */
PrintManager.prototype.clear = function()
{
    this.active   = false;
    this.distance = 0;
    this.lastX    = 0;
    this.lastY    = 0;
};
