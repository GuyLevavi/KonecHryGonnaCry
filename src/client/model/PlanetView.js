/**
 * Planet view: draws a Planet game in 3D with three.js
 *
 * The 2D canvases are hidden while it runs. It reads the game state every frame
 * (avatars, bonuses, zone, black hole, potato, jumps) and keeps one trail mesh per curve.
 *
 * @param {Game} game
 */
function PlanetView(game)
{
    this.game     = game;
    this.planet   = game.planet;
    this.trails   = {};
    this.heads    = {};
    this.bonuses  = {};
    this.flashes  = [];
    this.textures = {};
    this.width    = 0;
    this.camDir   = null;
    this.camUp    = null;
    this.follow   = null;
    this.lastEat  = 0;
    this.options  = this.loadOptions();
    this.ready    = false;
}

/**
 * Is WebGL available in this browser?
 *
 * @return {Boolean}
 */
PlanetView.isSupported = function()
{
    try {
        var canvas = document.createElement('canvas');

        return typeof(THREE) !== 'undefined' && !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
    } catch (e) {
        return false;
    }
};

/**
 * Trail segments per curve (buffer size)
 *
 * @type {Number}
 */
PlanetView.prototype.maxSegments = 16000;

/**
 * Minimum distance between two trail points
 *
 * @type {Number}
 */
PlanetView.prototype.pointSpacing = 0.35;

/**
 * Jump between two positions that means a teleport (swap), not a move
 *
 * @type {Number}
 */
PlanetView.prototype.teleportDistance = 4;

/**
 * Height of the low wall drawn along every trail
 *
 * @type {Number}
 */
PlanetView.prototype.wallHeight = 0.7;

/**
 * Jump apex height
 *
 * @type {Number}
 */
PlanetView.prototype.jumpHeight = 3;

/**
 * Hidden curves: their trail shows up this long after it was drawn (ms)
 *
 * @type {Number}
 */
PlanetView.prototype.hiddenDelay = 2200;

/**
 * Load saved view options
 *
 * @return {Object}
 */
PlanetView.prototype.loadOptions = function()
{
    var options = {xray: true, inset: true, follow: false};

    try {
        var saved = JSON.parse(window.localStorage.getItem('planetView') || '{}');

        for (var key in options) {
            if (options.hasOwnProperty(key) && typeof(saved[key]) === 'boolean') {
                options[key] = saved[key];
            }
        }
    } catch (e) { /* defaults */ }

    return options;
};

/**
 * Save view options
 */
PlanetView.prototype.saveOptions = function()
{
    try {
        window.localStorage.setItem('planetView', JSON.stringify(this.options));
    } catch (e) { /* private mode */ }
};

/**
 * Create the renderer and the scene
 *
 * @param {HTMLElement} container
 */
PlanetView.prototype.loadDOM = function(container)
{
    this.container = container;
    container.classList.add('planet');

    this.renderer = new THREE.WebGLRenderer({antialias: true});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x15151b);
    this.renderer.autoClear = false;
    this.renderer.domElement.className = 'game-planet';
    container.appendChild(this.renderer.domElement);

    this.scene       = new THREE.Scene();
    this.camera      = new THREE.PerspectiveCamera(40, 1, 1, 4000);
    this.insetCamera = new THREE.PerspectiveCamera(40, 1, 1, 4000);

    this.createStars();
    this.createGlobe();
    this.createControls(container);

    this.ready = true;
};

/**
 * Small buttons over the view: x-ray, far side inset, follow camera
 *
 * @param {HTMLElement} container
 */
PlanetView.prototype.createControls = function(container)
{
    var view  = this,
        bar   = document.createElement('div'),
        local = this.game.avatars.filter(function () { return this.local; }).count(),
        items = [
            ['xray', 'X-ray', 'Show trails on the far side of the planet'],
            ['inset', 'Far side', 'Small view of the other side of the planet']
        ];

    if (local === 1) {
        items.push(['follow', 'Follow me', 'Camera follows your curve']);
    } else {
        this.options.follow = false;
    }

    bar.className = 'planet-controls';

    items.forEach(function (item) {
        var button = document.createElement('button');

        button.type      = 'button';
        button.textContent = item[1];
        button.title     = item[2];
        button.className = view.options[item[0]] ? 'active' : '';
        button.addEventListener('click', function (e) {
            e.preventDefault();
            view.options[item[0]] = !view.options[item[0]];
            button.className = view.options[item[0]] ? 'active' : '';
            button.blur();
            view.saveOptions();
        });
        bar.appendChild(button);
    });

    this.insetLabel = document.createElement('div');
    this.insetLabel.className = 'planet-inset-label';
    this.insetLabel.textContent = 'far side';

    container.appendChild(bar);
    container.appendChild(this.insetLabel);
    this.controls = bar;
};

/**
 * Background stars
 */
PlanetView.prototype.createStars = function()
{
    var count     = 900,
        positions = new Float32Array(count * 3),
        geometry  = new THREE.BufferGeometry(),
        z, t, r, d, i;

    for (i = 0; i < count; i++) {
        z = Math.random() * 2 - 1;
        t = Math.random() * Math.PI * 2;
        r = Math.sqrt(1 - z * z);
        d = 1200 + Math.random() * 600;
        positions[i * 3]     = r * Math.cos(t) * d;
        positions[i * 3 + 1] = z * d;
        positions[i * 3 + 2] = r * Math.sin(t) * d;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({color: 0x8888aa, size: 1.5, sizeAttenuation: false})));
};

/**
 * The globe, with its grid, the storm cap and the black hole drawn by a shader
 */
PlanetView.prototype.createGlobe = function()
{
    this.globeUniforms = {
        uLight:    {value: new THREE.Vector3(0, 0, 1)},
        uStormC:   {value: new THREE.Vector3(0, 1, 0)},
        uStormCos: {value: -2},
        uHoleC:    {value: new THREE.Vector3(0, 1, 0)},
        uHoleCos:  {value: 2}
    };

    var material = new THREE.ShaderMaterial({
        uniforms: this.globeUniforms,
        vertexShader: [
            'varying vec3 vN;',
            'void main() {',
            '    vN = normalize(position);',
            '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
            '}'
        ].join('\n'),
        fragmentShader: [
            'uniform vec3 uLight;',
            'uniform vec3 uStormC;',
            'uniform float uStormCos;',
            'uniform vec3 uHoleC;',
            'uniform float uHoleCos;',
            'varying vec3 vN;',
            'void main() {',
            '    vec3 n = normalize(vN);',
            '    float light = 0.55 + 0.45 * max(dot(n, normalize(uLight)), 0.0);',
            '    vec3 base = vec3(0.13, 0.14, 0.17);',
            '    float lat = asin(clamp(n.y, -1.0, 1.0));',
            '    float lon = atan(n.z, n.x);',
            '    float stepA = 3.14159265 / 12.0;',
            '    float gl = abs(fract(lat / stepA + 0.5) - 0.5) * stepA;',
            '    float gm = abs(fract(lon / stepA + 0.5) - 0.5) * stepA * cos(lat);',
            '    float grid = 1.0 - smoothstep(0.0, 0.006, min(gl, gm));',
            '    base += grid * vec3(0.07, 0.08, 0.10);',
            '    float d = dot(n, normalize(uStormC));',
            '    if (d < uStormCos) { base = mix(base, vec3(0.45, 0.06, 0.08), 0.55); }',
            '    float edge = 1.0 - smoothstep(0.0, 0.012, abs(d - uStormCos));',
            '    base = mix(base, vec3(1.0, 0.35, 0.3), edge);',
            '    float h = dot(n, normalize(uHoleC));',
            '    if (h > uHoleCos) { base = vec3(0.0); }',
            '    float rim = 1.0 - smoothstep(0.0, 0.02, abs(h - uHoleCos));',
            '    base = mix(base, vec3(0.6, 0.3, 1.0), rim * step(uHoleCos, 1.0));',
            '    gl_FragColor = vec4(base * light, 1.0);',
            '}'
        ].join('\n')
    });

    this.globe = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
    this.scene.add(this.globe);
};

/**
 * Size of the square view
 *
 * @param {Number} width
 */
PlanetView.prototype.setDimension = function(width)
{
    if (!this.ready) { return; }

    this.width = width;
    this.renderer.setSize(width, width);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
};

/**
 * Start fresh (new round)
 */
PlanetView.prototype.clear = function()
{
    if (!this.ready) { return; }

    for (var id in this.trails) {
        if (this.trails.hasOwnProperty(id)) {
            this.resetTrail(this.trails[id]);
        }
    }

    this.flashes.forEach(function (flash) { this.scene.remove(flash.mesh); }, this);
    this.flashes.length = 0;
    this.camDir = null;
};

/**
 * Get (or create) the trail record of a curve
 *
 * @param {Avatar} avatar
 *
 * @return {Object}
 */
PlanetView.prototype.getTrail = function(avatar)
{
    var trail = this.trails[avatar.id];

    if (!trail) {
        var attribute = new THREE.BufferAttribute(new Float32Array(this.maxSegments * 36), 3),
            geometry  = new THREE.BufferGeometry(),
            color     = new THREE.Color(avatar.color);

        attribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', attribute);
        geometry.setDrawRange(0, 0);
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10000);

        trail = {
            avatar: avatar,
            color: avatar.color,
            geometry: geometry,
            attribute: attribute,
            mesh: new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color: color, side: THREE.DoubleSide})),
            ghost: new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
                color: color, side: THREE.DoubleSide, transparent: true, opacity: 0.18,
                depthWrite: false, depthFunc: THREE.GreaterDepth
            })),
            runs: [],
            current: null,
            pending: [],
            segments: 0,
            prevSide: new THREE.Vector3(),
            joined: false,
            last: null
        };

        trail.mesh.frustumCulled  = false;
        trail.ghost.frustumCulled = false;
        trail.ghost.renderOrder   = 2;

        this.scene.add(trail.mesh, trail.ghost);
        this.trails[avatar.id] = trail;
    }

    if (trail.color !== avatar.color) {
        trail.color = avatar.color;
        trail.mesh.material.color.set(avatar.color);
        trail.ghost.material.color.set(avatar.color);
    }

    return trail;
};

/**
 * Forget a trail's points and geometry
 *
 * @param {Object} trail
 */
PlanetView.prototype.resetTrail = function(trail)
{
    trail.runs.length    = 0;
    trail.pending.length = 0;
    trail.current  = null;
    trail.segments = 0;
    trail.joined   = false;
    trail.last     = null;
    trail.geometry.setDrawRange(0, 0);
};

/**
 * A curve moved (called for every position from the server)
 *
 * @param {Avatar} avatar
 */
PlanetView.prototype.track = function(avatar)
{
    if (!this.ready) { return; }

    var trail = this.getTrail(avatar),
        point = [avatar.x, avatar.y, avatar.z],
        last  = trail.last,
        distance = last ? this.distance(last, point) : 0,
        head  = this.heads[avatar.id];

    if (head && head.prev && this.distance(head.prev, point) < this.teleportDistance && this.distance(head.prev, point) > 0.01) {
        head.heading = [point[0] - head.prev[0], point[1] - head.prev[1], point[2] - head.prev[2]];
    }

    if (head) {
        head.prev = point;
    }

    if (!avatar.printing || !avatar.alive || this.isAirborne(avatar) || (last && distance > this.teleportDistance)) {
        trail.current = null;
        trail.last    = null;

        if (avatar.printing && avatar.alive && !this.isAirborne(avatar)) {
            this.startRun(trail, point);
        }

        return;
    }

    if (!trail.current) {
        this.startRun(trail, point);
        return;
    }

    if (distance >= this.pointSpacing) {
        trail.current.push(point);
        trail.last = point;

        if (avatar.hidden) {
            trail.pending.push({at: Date.now(), from: trail.current[trail.current.length - 2], to: point, run: trail.current});
        } else {
            this.addSegment(trail, trail.current[trail.current.length - 2], point, trail.current.length > 2);
        }
    }
};

/**
 * Start a new continuous run of trail
 *
 * @param {Object} trail
 * @param {Array} point
 */
PlanetView.prototype.startRun = function(trail, point)
{
    trail.current = [point];
    trail.runs.push(trail.current);
    trail.last   = point;
    trail.joined = false;
};

/**
 * Is a curve in the middle of a jump?
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
PlanetView.prototype.isAirborne = function(avatar)
{
    return this.getJumpHeight(avatar) > 0;
};

/**
 * Height of a jumping curve
 *
 * @param {Avatar} avatar
 *
 * @return {Number}
 */
PlanetView.prototype.getJumpHeight = function(avatar)
{
    var experiments = this.game.experiments,
        progress    = experiments && experiments.jumps && experiments.jumps[avatar.id] ? experiments.getJump(avatar, Date.now()) : false;

    return progress === false ? 0 : 4 * this.jumpHeight * progress * (1 - progress);
};

/**
 * Append one trail segment: a flat ribbon as wide as the curve plus a low wall
 *
 * @param {Object} trail
 * @param {Array} a
 * @param {Array} b
 * @param {Boolean} joined Continues the previous segment
 */
PlanetView.prototype.addSegment = function(trail, a, b, joined)
{
    if (trail.segments >= this.maxSegments) { return; }

    var array = trail.attribute.array,
        o     = trail.segments * 36,
        width = trail.avatar.radius,
        lift  = 0.05,
        wall  = this.wallHeight,
        na    = new THREE.Vector3(a[0], a[1], a[2]).normalize(),
        nb    = new THREE.Vector3(b[0], b[1], b[2]).normalize(),
        side  = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(na).normalize().multiplyScalar(width),
        sideA = joined && trail.joined ? trail.prevSide.clone() : side,
        put   = function (p, n, sv, s, up) {
            array[o++] = p[0] + n.x * up + sv.x * s;
            array[o++] = p[1] + n.y * up + sv.y * s;
            array[o++] = p[2] + n.z * up + sv.z * s;
        };

    put(a, na, sideA, -1, lift); put(b, nb, side, -1, lift); put(b, nb, side, 1, lift);
    put(a, na, sideA, -1, lift); put(b, nb, side, 1, lift); put(a, na, sideA, 1, lift);
    put(a, na, side, 0, 0); put(b, nb, side, 0, 0); put(b, nb, side, 0, wall);
    put(a, na, side, 0, 0); put(b, nb, side, 0, wall); put(a, na, side, 0, wall);

    trail.attribute.addUpdateRange(trail.segments * 36, 36);
    trail.attribute.needsUpdate = true;
    trail.prevSide.copy(side);
    trail.joined = true;
    trail.segments++;
    trail.geometry.setDrawRange(0, trail.segments * 12);
};

/**
 * Rebuild a trail's geometry from its runs (after a blast)
 *
 * @param {Object} trail
 */
PlanetView.prototype.rebuild = function(trail)
{
    var run, i, j;

    trail.segments = 0;
    trail.joined   = false;
    trail.attribute.clearUpdateRanges();

    for (i = 0; i < trail.runs.length; i++) {
        run = trail.runs[i];
        trail.joined = false;

        for (j = 1; j < run.length; j++) {
            if (!this.isPending(trail, run[j])) {
                this.addSegment(trail, run[j - 1], run[j], j > 1);
            }
        }
    }

    trail.attribute.clearUpdateRanges();
    trail.attribute.needsUpdate = true;
    trail.geometry.setDrawRange(0, trail.segments * 12);
};

/**
 * Is this point still waiting to be revealed (hidden curve)?
 *
 * @param {Object} trail
 * @param {Array} point
 *
 * @return {Boolean}
 */
PlanetView.prototype.isPending = function(trail, point)
{
    for (var i = trail.pending.length - 1; i >= 0; i--) {
        if (trail.pending[i].to === point) { return true; }
    }

    return false;
};

/**
 * Remove trails inside a ball, with a flash
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} z
 * @param {Number} radius
 * @param {Boolean} silent No flash
 */
PlanetView.prototype.blast = function(x, y, z, radius, silent)
{
    if (!this.ready) { return; }

    var center = [x, y, z],
        trail, runs, run, kept, id, i, j, changed;

    for (id in this.trails) {
        if (!this.trails.hasOwnProperty(id)) { continue; }

        trail   = this.trails[id];
        runs    = [];
        changed = false;

        for (i = 0; i < trail.runs.length; i++) {
            run  = trail.runs[i];
            kept = [];

            for (j = 0; j < run.length; j++) {
                if (this.distance(run[j], center) < radius + trail.avatar.radius) {
                    changed = true;
                    if (kept.length) { runs.push(kept); }
                    kept = [];
                } else {
                    kept.push(run[j]);
                }
            }

            if (kept.length) { runs.push(kept); }

            if (run === trail.current) {
                trail.current = kept.length && kept[kept.length - 1] === run[run.length - 1] ? kept : null;
                if (!trail.current) { trail.last = null; }
            }
        }

        if (changed) {
            trail.runs = runs;
            trail.pending = trail.pending.filter(function (p) { return this.distance(p.to, center) >= radius + trail.avatar.radius; }, this);
            this.rebuild(trail);
        }
    }

    if (!silent) {
        this.addFlash(x, y, z, radius, 0xffaa33);
    }
};

/**
 * Expanding flash (blast or death)
 */
PlanetView.prototype.addFlash = function(x, y, z, radius, color)
{
    var mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 20, 14),
        new THREE.MeshBasicMaterial({color: color, transparent: true, opacity: 0.6, depthWrite: false})
    );

    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.flashes.push({mesh: mesh, radius: radius, at: Date.now(), duration: 600});
};

/**
 * A curve died
 *
 * @param {Avatar} avatar
 */
PlanetView.prototype.onDie = function(avatar)
{
    if (this.ready && avatar) {
        this.addFlash(avatar.x, avatar.y, avatar.z, 2.5, 0xffffff);
    }
};

/**
 * Get (or create) the meshes of a curve's head
 *
 * @param {Avatar} avatar
 *
 * @return {Object}
 */
PlanetView.prototype.getHead = function(avatar)
{
    var head = this.heads[avatar.id];

    if (!head) {
        head = {
            color: null,
            prev: null,
            heading: null,
            ball: new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial()),
            ghost: new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshBasicMaterial({
                transparent: true, opacity: 0.35, depthWrite: false, depthFunc: THREE.GreaterDepth
            })),
            arrow: new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 12), new THREE.MeshBasicMaterial({color: 0xffffff})),
            ring: new THREE.Mesh(new THREE.RingGeometry(1.3, 1.65, 32), new THREE.MeshBasicMaterial({color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false})),
            shadow: new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false})),
            bomb: new THREE.Mesh(new THREE.RingGeometry(1.9, 2.4, 32), new THREE.MeshBasicMaterial({color: 0xff3300, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false})),
            label: this.createLabel(avatar.name, avatar.color)
        };

        head.ghost.renderOrder = 2;
        this.scene.add(head.ball, head.ghost, head.arrow, head.ring, head.shadow, head.bomb, head.label);
        this.heads[avatar.id] = head;
    }

    if (head.color !== avatar.color) {
        head.color = avatar.color;
        head.ball.material.color.set(avatar.color);
        head.ghost.material.color.set(avatar.color);
    }

    return head;
};

/**
 * Name label sprite
 *
 * @param {String} text
 * @param {String} color
 *
 * @return {THREE.Sprite}
 */
PlanetView.prototype.createLabel = function(text, color)
{
    var canvas  = document.createElement('canvas'),
        context = canvas.getContext('2d'),
        sprite;

    canvas.width  = 256;
    canvas.height = 64;
    context.font = 'bold 34px Lato, sans-serif';
    context.textAlign = 'center';
    context.lineWidth = 6;
    context.strokeStyle = '#000';
    context.strokeText(text, 128, 44);
    context.fillStyle = color;
    context.fillText(text, 128, 44);

    sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(canvas), depthTest: false, transparent: true}));
    sprite.scale.set(8, 2, 1);
    sprite.renderOrder = 5;

    return sprite;
};

/**
 * Place a curve's head and its decorations
 *
 * @param {Avatar} avatar
 * @param {Number} now
 */
PlanetView.prototype.updateHead = function(avatar, now)
{
    var head    = this.getHead(avatar),
        visible = avatar.present && (avatar.alive || !this.game.inRound),
        u       = new THREE.Vector3(avatar.x, avatar.y, avatar.z),
        r       = this.planet.radius,
        jump    = this.getJumpHeight(avatar),
        size    = Math.max(avatar.radius, 0.6),
        potato  = this.game.overlay.potato,
        hidden  = avatar.hidden && !avatar.local,
        outward;

    if (u.lengthSq() < 1e-6) { visible = false; }

    u.normalize();
    outward = u.clone().multiplyScalar(r * 3);

    // three.js only skips an object when visible is exactly false
    head.ball.visible   = !!(visible && !hidden);
    head.ghost.visible  = !!(visible && !hidden && this.options.xray && avatar.alive);
    head.label.visible  = !!(visible && !hidden && avatar.alive);
    head.ring.visible   = !!(visible && !hidden && avatar.alive && avatar.local);
    head.shadow.visible = !!(visible && jump > 0);
    head.bomb.visible   = !!(visible && potato && potato.holder === avatar.id && avatar.alive);
    head.arrow.visible  = !!(visible && !hidden && avatar.alive && head.heading !== null);

    if (!visible) { return; }

    head.ball.position.copy(u).multiplyScalar(r + size + jump);
    head.ball.scale.setScalar(size * 1.4);
    head.ball.material.color.set(avatar.alive ? avatar.color : '#555555');
    head.ghost.position.copy(head.ball.position);
    head.ghost.scale.copy(head.ball.scale);

    head.label.position.copy(u).multiplyScalar(r + size + jump + 3.5);

    head.ring.position.copy(u).multiplyScalar(r + 0.12);
    head.ring.lookAt(outward);

    head.shadow.position.copy(u).multiplyScalar(r + 0.1);
    head.shadow.lookAt(outward);
    head.shadow.scale.setScalar(size * 1.3);

    head.bomb.position.copy(u).multiplyScalar(r + 0.15);
    head.bomb.lookAt(outward);
    head.bomb.material.opacity = 0.5 + 0.4 * Math.sin(now / 90);

    if (head.heading) {
        var h = new THREE.Vector3(head.heading[0], head.heading[1], head.heading[2]);

        h.addScaledVector(u, -h.dot(u)).normalize();
        head.arrow.position.copy(head.ball.position).addScaledVector(h, size * 1.4 + 1);
        head.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), h);
    }
};

/**
 * Bonuses on the planet
 */
PlanetView.prototype.updateBonuses = function()
{
    var bonuses = this.game.bonusManager.bonuses.items,
        seen    = {},
        bonus, sprite, id, u, i;

    for (i = bonuses.length - 1; i >= 0; i--) {
        bonus = bonuses[i];
        seen[bonus.id] = true;
        sprite = this.bonuses[bonus.id];

        if (!sprite) {
            sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: this.getTexture(bonus.asset), transparent: true}));
            u = new THREE.Vector3(bonus.x, bonus.y, bonus.z || 0).normalize();
            sprite.position.copy(u).multiplyScalar(this.planet.radius + bonus.radius * 0.8);
            this.scene.add(sprite);
            this.bonuses[bonus.id] = sprite;
        }

        if (!bonus.animation.done) {
            bonus.update();
        }

        sprite.scale.setScalar(Math.max(0.01, bonus.drawWidth || bonus.radius * 2));
    }

    for (id in this.bonuses) {
        if (this.bonuses.hasOwnProperty(id) && !seen[id]) {
            this.scene.remove(this.bonuses[id]);
            this.bonuses[id].material.dispose();
            delete this.bonuses[id];
        }
    }
};

/**
 * Texture for a bonus image (cached)
 *
 * @param {HTMLImageElement|HTMLCanvasElement} image
 *
 * @return {THREE.Texture|null}
 */
PlanetView.prototype.getTexture = function(image)
{
    if (!image) { return null; }

    for (var key in this.textures) {
        if (this.textures.hasOwnProperty(key) && this.textures[key].image === image) {
            return this.textures[key];
        }
    }

    var texture = image.tagName === 'CANVAS' ? new THREE.CanvasTexture(image) : new THREE.Texture(image);

    texture.needsUpdate = true;
    this.textures['t' + Object.keys(this.textures).length] = texture;

    return texture;
};

/**
 * Storm cap and black hole uniforms
 */
PlanetView.prototype.updateGlobe = function(now)
{
    var r     = this.planet.radius,
        zone  = this.game.overlay.zone,
        hole  = this.game.overlay.hole,
        holeRadius;

    this.globe.scale.setScalar(r);

    if (zone && zone.planetZone && zone.radius < Math.PI * r - 0.01) {
        this.globeUniforms.uStormC.value.set(zone.x, zone.y, zone.z);
        this.globeUniforms.uStormCos.value = Math.cos(zone.radius / r);
    } else {
        this.globeUniforms.uStormCos.value = -2;
    }

    if (hole && typeof(hole.z) === 'number') {
        holeRadius = this.game.overlay.getHoleRadius();
        this.globeUniforms.uHoleC.value.set(hole.x, hole.y, hole.z);
        this.globeUniforms.uHoleCos.value = Math.cos(holeRadius / r);

        // The hole eats trails as it grows (the server does the same every 250 ms)
        if (now - this.lastEat > 250) {
            this.lastEat = now;
            this.blast(hole.x, hole.y, hole.z, holeRadius, true);
        }
    } else {
        this.globeUniforms.uHoleCos.value = 2;
    }
};

/**
 * Hidden curves: reveal trail pieces that are old enough
 *
 * @param {Number} now
 */
PlanetView.prototype.revealPending = function(now)
{
    var id, trail, piece;

    for (id in this.trails) {
        if (!this.trails.hasOwnProperty(id)) { continue; }

        trail = this.trails[id];

        while (trail.pending.length && (now - trail.pending[0].at > this.hiddenDelay || !trail.avatar.hidden)) {
            piece = trail.pending.shift();
            trail.joined = false;
            this.addSegment(trail, piece.from, piece.to, false);
        }
    }
};

/**
 * Point the camera
 *
 * @param {Number} step
 */
PlanetView.prototype.updateCamera = function(step)
{
    var r       = this.planet.radius,
        dt      = Math.min(0.1, (step || 16) / 1000),
        fov     = THREE.MathUtils.degToRad(this.camera.fov),
        dist    = r / Math.sin(fov / 2) * 1.08,
        want    = new THREE.Vector3(),
        zone    = this.game.overlay.zone,
        avatars = this.game.avatars.items,
        me      = null,
        avatar, i;

    for (i = avatars.length - 1; i >= 0; i--) {
        avatar = avatars[i];

        if (avatar.present && avatar.alive && (avatar.x || avatar.y || avatar.z)) {
            want.addScaledVector(new THREE.Vector3(avatar.x, avatar.y, avatar.z).normalize(), avatar.local ? 3 : 1);

            if (avatar.local && !me) { me = avatar; }
        }
    }

    if (zone && zone.planetZone && zone.radius < Math.PI * r - 0.01) {
        want.addScaledVector(new THREE.Vector3(zone.x, zone.y, zone.z).normalize(), 6);
    }

    if (this.game.overlay.hole && typeof(this.game.overlay.hole.z) === 'number') {
        want.addScaledVector(new THREE.Vector3(this.game.overlay.hole.x, this.game.overlay.hole.y, this.game.overlay.hole.z).normalize(), 2);
    }

    if (!this.camDir) {
        this.camDir = want.lengthSq() > 0.01 ? want.clone().normalize() : new THREE.Vector3(0, 0, 1);
        this.camUp  = new THREE.Vector3(0, 1, 0);
    } else if (want.lengthSq() > 0.04) {
        this.camDir.lerp(want.normalize(), 1 - Math.exp(-dt * 1.2)).normalize();
    }

    if (this.options.follow && me && me.alive) {
        var head = this.heads[me.id],
            u    = new THREE.Vector3(me.x, me.y, me.z).normalize(),
            h    = head && head.heading ? new THREE.Vector3(head.heading[0], head.heading[1], head.heading[2]) : null,
            target;

        if (h && h.lengthSq() > 0) {
            h.addScaledVector(u, -h.dot(u)).normalize();
            target = u.clone().multiplyScalar(r + 30).addScaledVector(h, -26);

            if (!this.follow) { this.follow = target.clone(); }

            this.follow.lerp(target, 1 - Math.exp(-dt * 3));
            this.camera.position.copy(this.follow);
            this.camera.up.copy(u);
            this.camera.lookAt(u.clone().multiplyScalar(r).addScaledVector(h, 8));
            this.camDir.copy(u);
            this.camUp.copy(h);
            return;
        }
    }

    this.follow = null;
    this.camUp.addScaledVector(this.camDir, -this.camUp.dot(this.camDir));

    if (this.camUp.lengthSq() < 1e-4) {
        this.camUp.set(0, 1, 0).addScaledVector(this.camDir, -this.camDir.y);
    }

    this.camUp.normalize();
    this.camera.position.copy(this.camDir).multiplyScalar(dist);
    this.camera.up.copy(this.camUp);
    this.camera.lookAt(0, 0, 0);
};

/**
 * Draw a frame
 *
 * @param {Number} step
 */
PlanetView.prototype.draw = function(step)
{
    if (!this.ready || !this.width) { return; }

    var now   = Date.now(),
        width = this.width,
        ghost = this.options.xray,
        id, i, flash, progress, size;

    this.revealPending(now);

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        this.updateHead(this.game.avatars.items[i], now);
    }

    for (id in this.trails) {
        if (this.trails.hasOwnProperty(id)) {
            this.trails[id].ghost.visible = !!ghost;
        }
    }

    for (i = this.flashes.length - 1; i >= 0; i--) {
        flash    = this.flashes[i];
        progress = (now - flash.at) / flash.duration;

        if (progress >= 1) {
            this.scene.remove(flash.mesh);
            flash.mesh.geometry.dispose();
            this.flashes.splice(i, 1);
        } else {
            flash.mesh.scale.setScalar(Math.max(0.1, flash.radius * (0.4 + progress)));
            flash.mesh.material.opacity = 0.6 * (1 - progress);
        }
    }

    this.updateBonuses();
    this.updateGlobe(now);
    this.updateCamera(step);

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, width);
    this.renderer.clear();
    this.globeUniforms.uLight.value.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);

    this.insetLabel.style.display = this.options.inset ? 'block' : 'none';

    if (this.options.inset) {
        size = Math.round(width * 0.28);
        this.insetCamera.aspect = 1;
        this.insetCamera.updateProjectionMatrix();
        this.insetCamera.position.copy(this.camera.position).normalize().multiplyScalar(-this.camera.position.length());
        this.insetCamera.up.copy(this.camera.up);
        this.insetCamera.lookAt(0, 0, 0);

        this.setGhosts(false);
        this.renderer.setScissorTest(true);
        this.renderer.setScissor(width - size - 6, 6, size, size);
        this.renderer.setViewport(width - size - 6, 6, size, size);
        this.renderer.setClearColor(0x1c1c24);
        this.renderer.clear();
        this.renderer.setClearColor(0x15151b);
        this.globeUniforms.uLight.value.copy(this.insetCamera.position);
        this.renderer.render(this.scene, this.insetCamera);
        this.renderer.setScissorTest(false);
        this.setGhosts(ghost);
    }
};

/**
 * Show or hide the x-ray ghosts and labels (hidden in the inset)
 *
 * @param {Boolean} visible
 */
PlanetView.prototype.setGhosts = function(visible)
{
    var id;

    for (id in this.trails) {
        if (this.trails.hasOwnProperty(id)) {
            this.trails[id].ghost.visible = !!visible;
        }
    }

    for (id in this.heads) {
        if (this.heads.hasOwnProperty(id)) {
            this.heads[id].ghost.visible = !!(visible && this.heads[id].ball.visible);

            if (!visible) {
                this.heads[id].label.visible = false;
            }
        }
    }
};

/**
 * Distance between two points
 *
 * @return {Number}
 */
PlanetView.prototype.distance = function(a, b)
{
    var dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];

    return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

/**
 * Remove everything
 */
PlanetView.prototype.destroy = function()
{
    if (!this.ready) { return; }

    this.ready = false;
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }

    if (this.controls && this.controls.parentNode) {
        this.controls.parentNode.removeChild(this.controls);
    }

    if (this.insetLabel && this.insetLabel.parentNode) {
        this.insetLabel.parentNode.removeChild(this.insetLabel);
    }

    this.container.classList.remove('planet');
};
