/**
 * Player colors
 *
 * The first six are the players of the original Achtung, die Kurve, with
 * the exact colors of the Flash game (Curve Fever 1). The rest are extra colors picked to stay
 * as far from each other as possible on a dark background (CIEDE2000).
 *
 * The list is in the order new players get them: each next color is the one
 * that is the most different from all the colors before it.
 */
var Palette = {
    colors: [
        { name: 'Fred',         color: '#ff0000', og: true },
        { name: 'Greenlee',     color: '#00ff00', og: true },
        { name: 'Pinkney',      color: '#ff00ff', og: true },
        { name: 'Bluebell',     color: '#00ffff', og: true },
        { name: 'Willem',       color: '#ff8000', og: true },
        { name: 'Greydon',      color: '#cccccc', og: true },
        { name: 'Cyanide',      color: '#5cfff0' },
        { name: 'Lemmy',        color: '#f2e600' },
        { name: 'Navy Seal',    color: '#3366ff' },
        { name: 'Lavendork',    color: '#d7b4ff' },
        { name: 'Whitney',      color: '#ffffff' },
        { name: 'Brownie',      color: '#9c6a3a' },
        { name: 'Salmonella',   color: '#ffa08c' },
        { name: 'Goldie Hawn',  color: '#c9a400' },
        { name: 'Minty Python', color: '#7dffb0' },
        { name: 'Limey',        color: '#b4ff3a' },
        { name: 'Purplexed',    color: '#a24bff' }
    ],

    /**
     * Find a palette entry by color
     *
     * @param {String} color
     *
     * @return {Object|null}
     */
    get: function(color)
    {
        if (typeof(color) !== 'string') { return null; }

        color = color.toLowerCase();

        for (var i = 0; i < this.colors.length; i++) {
            if (this.colors[i].color === color) {
                return this.colors[i];
            }
        }

        return null;
    },

    /**
     * Is this one of the palette colors?
     *
     * @param {String} color
     *
     * @return {Boolean}
     */
    has: function(color)
    {
        return this.get(color) !== null;
    },

    /**
     * Name of a color
     *
     * @param {String} color
     *
     * @return {String}
     */
    getName: function(color)
    {
        var entry = this.get(color);

        return entry ? entry.name : '';
    },

    /**
     * Normalize a color to the palette, or null
     *
     * @param {String} color
     *
     * @return {String|null}
     */
    normalize: function(color)
    {
        var entry = this.get(color);

        return entry ? entry.color : null;
    },

    /**
     * Closest palette color to any hex color (for old profiles)
     *
     * @param {String} color
     *
     * @return {String}
     */
    closest: function(color)
    {
        var matches = typeof(color) === 'string' ? color.match(/^#([a-fA-F0-9]{2})([a-fA-F0-9]{2})([a-fA-F0-9]{2})$/) : null,
            best = this.colors[0].color,
            bestDistance = Infinity,
            rgb, entry, distance, i;

        if (!matches) { return best; }

        rgb = [parseInt(matches[1], 16), parseInt(matches[2], 16), parseInt(matches[3], 16)];

        // Compare hues, not brightness: dark colors were never allowed anyway
        var brightest = Math.max(rgb[0], rgb[1], rgb[2], 1);

        rgb = rgb.map(function (value) { return value * 255 / brightest; });

        for (i = 0; i < this.colors.length; i++) {
            entry    = this.colors[i].color;
            distance = Math.pow(parseInt(entry.substr(1, 2), 16) - rgb[0], 2) * 2 +
                Math.pow(parseInt(entry.substr(3, 2), 16) - rgb[1], 2) * 4 +
                Math.pow(parseInt(entry.substr(5, 2), 16) - rgb[2], 2) * 3;

            if (distance < bestDistance) {
                bestDistance = distance;
                best = entry;
            }
        }

        return best;
    },

    /**
     * First color nobody uses yet, in the palette order
     *
     * @param {Array} used Colors already taken
     *
     * @return {String}
     */
    getFree: function(used)
    {
        var taken = (used || []).map(function (color) { return String(color).toLowerCase(); });

        for (var i = 0; i < this.colors.length; i++) {
            if (taken.indexOf(this.colors[i].color) < 0) {
                return this.colors[i].color;
            }
        }

        return this.colors[taken.length % this.colors.length].color;
    },

    /**
     * Random color
     *
     * @return {String}
     */
    getRandom: function()
    {
        return this.colors[Math.floor(Math.random() * this.colors.length)].color;
    }
};
