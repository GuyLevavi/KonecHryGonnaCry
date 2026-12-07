/*
 * Konec Hry 3D: Planet prototype.
 *
 * A standalone, client-only sketch of the "Planet" design from the 3D design doc:
 * curves drive on the surface of a sphere, trails are flat ribbons with a low wall,
 * collisions use a 3D spatial hash, and the shared camera keeps the whole globe in view.
 * It does not touch the real game code; the server version would move the
 * simulation half of this file into src/server.
 */
import * as THREE from 'three';

// ---------------------------------------------------------------- constants

const SPEED          = 16;          // units per second, same as BaseAvatar.velocity
const TURN           = 2.8;         // radians per second, same as angularVelocityBase * 1000
const HEAD_RADIUS    = 0.6;         // same as BaseAvatar.radius
const HIT_DISTANCE   = HEAD_RADIUS * 2;
const POINT_SPACING  = 0.4;         // trail point every 0.4 units
const OWN_LATENCY    = 5;           // own newest trail points that can't kill you
const PRINT_DELAY    = 1.0;         // seconds of no trail after spawn
const HOLE_EVERY     = [2.2, 4.5];  // seconds between holes
const HOLE_LENGTH    = 0.2;         // seconds of hole
const JUMP_TIME      = 0.65;        // seconds airborne, same as ExperimentJump
const JUMP_HEIGHT    = 3;           // apex height in units
const JUMP_WINDOW    = 80;          // ms between the two key presses
const JUMPS_PER_ROUND = 3;
const STORM_GRACE    = 2;           // seconds outside the zone before death
const MAX_SEGMENTS   = 12000;       // per player
const WALL_HEIGHT    = 0.7;
const RIBBON_LIFT    = 0.05;
const STEP           = 1 / 60;
const CELL           = 2;

const COLORS = [
    ['Red', '#ff4136'], ['Blue', '#2f8cff'], ['Green', '#2ecc40'], ['Yellow', '#ffdc00'],
    ['Magenta', '#f012be'], ['Cyan', '#39cccc'], ['Orange', '#ff851b'], ['White', '#f5f5f5'],
];

// Storm cap angular radius (radians) over time: [seconds, radius]. PI = whole planet.
const STORM_KEYS = [[0, Math.PI], [6, Math.PI], [16, 2.0], [22, 2.0], [30, 1.35], [35, 1.35],
    [43, 0.85], [48, 0.85], [55, 0.45], [60, 0.45], [67, 0.22]];

// ---------------------------------------------------------------- helpers

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

function randomUnit(out) {
    const z = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    return out.set(r * Math.cos(t), z, r * Math.sin(t));
}

function randomTangent(u, out) {
    randomUnit(out);
    out.addScaledVector(u, -out.dot(u));
    return out.normalize();
}

/** Move along the great circle given by position u and heading h, by angle a (in place). */
function advance(u, h, a) {
    const c = Math.cos(a), s = Math.sin(a);
    tmpA.copy(u).multiplyScalar(c).addScaledVector(h, s);
    h.multiplyScalar(c).addScaledVector(u, -s);
    u.copy(tmpA).normalize();
    h.addScaledVector(u, -h.dot(u)).normalize();
}

/** Rotate heading h around normal u by angle a (positive = left seen from outside). */
function steer(u, h, a) {
    const c = Math.cos(a), s = Math.sin(a);
    tmpB.crossVectors(u, h);
    h.multiplyScalar(c).addScaledVector(tmpB, s).normalize();
}

function stormRadius(t) {
    for (let i = 1; i < STORM_KEYS.length; i++) {
        const [t1, r1] = STORM_KEYS[i];
        const [t0, r0] = STORM_KEYS[i - 1];
        if (t <= t1) { return r0 + (r1 - r0) * (t - t0) / (t1 - t0); }
    }
    return STORM_KEYS[STORM_KEYS.length - 1][1];
}

// ---------------------------------------------------------------- spatial hash

class SpatialHash {
    constructor() { this.cells = new Map(); }
    key(x, y, z) {
        return ((Math.floor(x / CELL) + 64) * 128 + (Math.floor(y / CELL) + 64)) * 128 + (Math.floor(z / CELL) + 64);
    }
    clear() { this.cells.clear(); }
    add(point) {
        const k = this.key(point.x, point.y, point.z);
        let cell = this.cells.get(k);
        if (!cell) { cell = []; this.cells.set(k, cell); }
        cell.push(point);
    }
    /** First trail point within `dist` of p that isn't one of the player's newest ones. */
    hit(p, dist, player) {
        const ix = Math.floor(p.x / CELL), iy = Math.floor(p.y / CELL), iz = Math.floor(p.z / CELL);
        const d2 = dist * dist;
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const cell = this.cells.get(((ix + dx + 64) * 128 + (iy + dy + 64)) * 128 + (iz + dz + 64));
                    if (!cell) { continue; }
                    for (let i = 0; i < cell.length; i++) {
                        const q = cell[i];
                        if (q.owner === player && q.index > player.pointCount - OWN_LATENCY) { continue; }
                        const ex = q.x - p.x, ey = q.y - p.y, ez = q.z - p.z;
                        if (ex * ex + ey * ey + ez * ez < d2) { return q; }
                    }
                }
            }
        }
        return null;
    }
}

// ---------------------------------------------------------------- rendering setup

const container = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x0d0d12);
renderer.autoClear = false;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 1, 2000);
const insetCamera = new THREE.PerspectiveCamera(40, 1, 1, 2000);

// Stars, for a sense of rotation
{
    const n = 900, pos = new Float32Array(n * 3), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { randomUnit(v).multiplyScalar(600 + Math.random() * 300).toArray(pos, i * 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8888aa, size: 1.6, sizeAttenuation: false })));
}

const globeUniforms = {
    uLight:      { value: new THREE.Vector3(0, 0, 1) },
    uStormC:     { value: new THREE.Vector3(0, 1, 0) },
    uStormCos:   { value: -2 },
};

const globeMaterial = new THREE.ShaderMaterial({
    uniforms: globeUniforms,
    vertexShader: `
        varying vec3 vN;
        void main() {
            vN = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
    fragmentShader: `
        uniform vec3 uLight;
        uniform vec3 uStormC;
        uniform float uStormCos;
        varying vec3 vN;
        void main() {
            vec3 n = normalize(vN);
            float light = 0.55 + 0.45 * max(dot(n, normalize(uLight)), 0.0);
            vec3 base = vec3(0.13, 0.14, 0.17);
            float lat = asin(clamp(n.y, -1.0, 1.0));
            float lon = atan(n.z, n.x);
            float step = 3.14159265 / 12.0;
            float gl = abs(fract(lat / step + 0.5) - 0.5) * step;
            float gm = abs(fract(lon / step + 0.5) - 0.5) * step * cos(lat);
            float grid = 1.0 - smoothstep(0.0, 0.006, min(gl, gm));
            base += grid * vec3(0.07, 0.08, 0.10);
            float d = dot(n, normalize(uStormC));
            if (d < uStormCos) { base = mix(base, vec3(0.45, 0.06, 0.08), 0.55); }
            float edge = 1.0 - smoothstep(0.0, 0.012, abs(d - uStormCos));
            base = mix(base, vec3(1.0, 0.35, 0.3), edge);
            gl_FragColor = vec4(base * light, 1.0);
        }`,
});

let globe = null;
let R = 30;

function buildGlobe(radius) {
    if (globe) { scene.remove(globe); globe.geometry.dispose(); }
    globe = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), globeMaterial);
    globe.renderOrder = 0;
    scene.add(globe);
}

// ---------------------------------------------------------------- players

class Player {
    constructor(index, human, keys) {
        this.index = index;
        this.name = human ? `P${index + 1}` : `Bot ${index + 1}`;
        this.colorName = COLORS[index][0];
        this.color = new THREE.Color(COLORS[index][1]);
        this.human = human;
        this.keys = keys || null;
        this.score = 0;
        this.u = new THREE.Vector3();
        this.h = new THREE.Vector3();
        this.down = { left: 0, right: 0 };
        this.prevSide = new THREE.Vector3();
        this.joined = false;

        const positions = new Float32Array(MAX_SEGMENTS * 12 * 3);
        this.geometry = new THREE.BufferGeometry();
        this.positionAttr = new THREE.BufferAttribute(positions, 3);
        this.positionAttr.setUsage(THREE.DynamicDrawUsage);
        this.geometry.setAttribute('position', this.positionAttr);
        this.geometry.setDrawRange(0, 0);
        this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1000);

        this.trail = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ color: this.color, side: THREE.DoubleSide }));
        this.trail.frustumCulled = false;
        this.ghost = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
            color: this.color, side: THREE.DoubleSide, transparent: true, opacity: 0.2,
            depthWrite: false, depthFunc: THREE.GreaterDepth,
        }));
        this.ghost.frustumCulled = false;
        this.ghost.renderOrder = 2;

        this.head = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: this.color }));
        this.headRing = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
        this.headGhost = new THREE.Mesh(this.head.geometry, new THREE.MeshBasicMaterial({
            color: this.color, transparent: true, opacity: 0.35, depthWrite: false, depthFunc: THREE.GreaterDepth,
        }));
        this.headGhost.renderOrder = 2;
        this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
        this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));

        this.label = makeLabel(this.name, COLORS[index][1]);

        scene.add(this.trail, this.ghost, this.head, this.headGhost, this.shadow, this.arrow);
        if (human) { scene.add(this.headRing, this.label); }
    }

    dispose() {
        scene.remove(this.trail, this.ghost, this.head, this.headGhost, this.shadow, this.arrow, this.headRing, this.label);
        this.geometry.dispose();
    }

    spawn(u, h) {
        this.u.copy(u);
        this.h.copy(h);
        this.alive = true;
        this.segments = 0;
        this.pointCount = 0;
        this.last = null;
        this.printDelay = PRINT_DELAY;
        this.holeIn = HOLE_EVERY[0] + Math.random() * (HOLE_EVERY[1] - HOLE_EVERY[0]);
        this.holeLeft = 0;
        this.air = 0;
        this.jumps = JUMPS_PER_ROUND;
        this.storm = 0;
        this.turn = 0;
        this.botTimer = 0;
        this.geometry.setDrawRange(0, 0);
        this.head.material.color.copy(this.color);
    }

    get airborne() { return this.air > 0; }

    get height() {
        if (this.air <= 0) { return 0; }
        const t = 1 - this.air / JUMP_TIME;
        return 4 * JUMP_HEIGHT * t * (1 - t);
    }

    jump() {
        if (!this.alive || this.airborne || this.jumps <= 0 || !options.jump) { return; }
        this.jumps--;
        this.air = JUMP_TIME;
        this.last = null;
    }

    /** Append a ribbon + wall segment from a to b (both on the surface). */
    addSegment(a, b) {
        if (this.segments >= MAX_SEGMENTS) { return; }
        const arr = this.positionAttr.array;
        let o = this.segments * 36;
        const na = tmpA.copy(a).normalize(), nb = tmpB.copy(b).normalize();
        const side = tmpC.subVectors(b, a).cross(na).normalize().multiplyScalar(HEAD_RADIUS);
        // Point a reuses the previous segment's side vector so bends have no gaps
        const sideA = this.joined ? this.prevSide : side;
        const put = (p, n, s, lift) => {
            const sv = p === a ? sideA : side;
            arr[o++] = p.x + n.x * lift + sv.x * s;
            arr[o++] = p.y + n.y * lift + sv.y * s;
            arr[o++] = p.z + n.z * lift + sv.z * s;
        };
        // ribbon (flat, as wide as the collision width)
        put(a, na, -1, RIBBON_LIFT); put(b, nb, -1, RIBBON_LIFT); put(b, nb, 1, RIBBON_LIFT);
        put(a, na, -1, RIBBON_LIFT); put(b, nb, 1, RIBBON_LIFT); put(a, na, 1, RIBBON_LIFT);
        // low wall along the centre line, readable near the horizon
        put(a, na, 0, 0); put(b, nb, 0, 0); put(b, nb, 0, WALL_HEIGHT);
        put(a, na, 0, 0); put(b, nb, 0, WALL_HEIGHT); put(a, na, 0, WALL_HEIGHT);
        this.prevSide.copy(side);
        this.joined = true;
        this.positionAttr.addUpdateRange(this.segments * 36, 36);
        this.positionAttr.needsUpdate = true;
        this.segments++;
        this.geometry.setDrawRange(0, this.segments * 12);
    }

    updateMeshes() {
        const lift = HEAD_RADIUS + this.height;
        this.head.position.copy(this.u).multiplyScalar(R + lift);
        this.head.scale.setScalar(this.airborne ? 1.15 : 0.95);
        this.headGhost.position.copy(this.head.position);
        this.headGhost.scale.copy(this.head.scale);

        this.arrow.visible = this.alive;
        this.arrow.position.copy(this.head.position).addScaledVector(this.h, 1.9);
        this.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.h);

        this.shadow.visible = this.alive && this.airborne;
        this.shadow.position.copy(this.u).multiplyScalar(R + 0.08);
        this.shadow.lookAt(tmpA.copy(this.u).multiplyScalar(R * 2));

        this.headRing.position.copy(this.u).multiplyScalar(R + 0.1);
        this.headRing.lookAt(tmpA.copy(this.u).multiplyScalar(R * 2));
        this.headRing.visible = this.alive;

        this.label.position.copy(this.u).multiplyScalar(R + lift + 3.2);
        this.label.visible = this.alive;
    }
}

function makeLabel(text, color) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    g.font = 'bold 40px Lato, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 6;
    g.strokeStyle = '#000';
    g.strokeText(text, 64, 46);
    g.fillStyle = color;
    g.fillText(text, 64, 46);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(5, 2.5, 1);
    s.renderOrder = 5;
    return s;
}

// ---------------------------------------------------------------- game state

const options = { camera: 'overview', xray: true, inset: true, storm: true, jump: true, p2: false, bots: 5 };
const hash = new SpatialHash();
const debug = { god: false };
let players = [];
let time = 0;
let roundOver = 0;
const storm = { center: new THREE.Vector3(0, 1, 0), radius: Math.PI };

const banner = document.getElementById('banner');
const scores = document.getElementById('scores');
const stormInfo = document.getElementById('storm-info');

function planetRadius(count) {
    // Same surface area as the flat map for this many players (BaseGame.getSize)
    // Battle Royale plays on a 1.6x bigger map, like GameModeRoyale
    const side = Math.sqrt(6400 + (count - 1) * 1280) * (options.storm ? 1.6 : 1);
    return side / (2 * Math.sqrt(Math.PI));
}

function setupPlayers() {
    const keep = players.map(p => p.score);
    players.forEach(p => p.dispose());
    players = [];
    players.push(new Player(0, true, { left: 'ArrowLeft', right: 'ArrowRight' }));
    if (options.p2) { players.push(new Player(1, true, { left: 'KeyA', right: 'KeyD' })); }
    for (let i = 0; i < options.bots && players.length < 8; i++) { players.push(new Player(players.length, false)); }
    players.forEach((p, i) => { p.score = keep[i] || 0; });
    newRound();
}

function newRound() {
    R = planetRadius(players.length);
    buildGlobe(R);
    hash.clear();
    time = 0;
    roundOver = 0;
    banner.textContent = '';
    randomUnit(storm.center);
    storm.radius = Math.PI;

    const spots = [];
    const u = new THREE.Vector3(), h = new THREE.Vector3();
    for (const p of players) {
        let tries = 0;
        do { randomUnit(u); tries++; } while (tries < 200 && spots.some(s => s.angleTo(u) < 0.7));
        spots.push(u.clone());
        randomTangent(u, h);
        p.spawn(u, h);
    }
    // Start the shared camera above the humans
    camDir.set(0, 0, 0);
    players.filter(p => p.human).forEach(p => camDir.add(p.u));
    if (camDir.lengthSq() < 0.01) { camDir.copy(players[0].u); }
    camDir.normalize();
    camUp.copy(players[0].h);
}

function kill(p, reason) {
    if (!p.alive) { return; }
    p.alive = false;
    p.head.material.color.set(0x555555);
    for (const o of players) { if (o.alive) { o.score++; } }
    if (reason) { flash(p, reason); }
}

let flashText = '', flashTimer = 0;
function flash(p, text) {
    if (p.human) { flashText = `${p.name} ${text}`; flashTimer = 1.5; }
}

// ---------------------------------------------------------------- input

const held = new Set();

window.addEventListener('keydown', e => {
    if (e.repeat) { return; }
    held.add(e.code);
    const now = performance.now();
    for (const p of players) {
        if (!p.human) { continue; }
        if (e.code === p.keys.left || e.code === p.keys.right) {
            const mine = e.code === p.keys.left ? 'left' : 'right';
            const other = mine === 'left' ? 'right' : 'left';
            p.down[mine] = now;
            if (held.has(p.keys[other]) && now - p.down[other] <= JUMP_WINDOW) { p.jump(); }
            e.preventDefault();
        }
    }
    if (e.code === 'Space') { newRound(); e.preventDefault(); }
    if (e.code === 'KeyC') { cycleCamera(); }
    if (e.code === 'KeyX') { setOption('xray', !options.xray); }
    if (e.code === 'KeyI') { setOption('inset', !options.inset); }
});
window.addEventListener('keyup', e => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

function humanTurn(p) {
    const l = held.has(p.keys.left), r = held.has(p.keys.right);
    return l && !r ? 1 : (r && !l ? -1 : 0);
}

// ---------------------------------------------------------------- bots

const simU = new THREE.Vector3(), simH = new THREE.Vector3(), simP = new THREE.Vector3();
const fakeOwner = { pointCount: 0 };

function botThink(p) {
    let best = 0, bestScore = -Infinity, bestSurvive = 0;
    const cosStorm = Math.cos(storm.radius - 0.15);
    fakeOwner.pointCount = p.pointCount;
    for (const choice of [-1, 0, 1]) {
        simU.copy(p.u); simH.copy(p.h);
        let survive = 0;
        for (let s = 0; s < 22; s++) {
            steer(simU, simH, choice * TURN * 0.08);
            advance(simU, simH, SPEED * 0.08 / R);
            simP.copy(simU).multiplyScalar(R);
            if (hash.hit(simP, HIT_DISTANCE + 0.5, p)) { break; }
            if (options.storm && simU.dot(storm.center) < cosStorm && p.u.dot(storm.center) >= cosStorm) { break; }
            survive++;
        }
        let score = survive + (choice === p.turn ? 0.6 : 0) + Math.random() * 0.8;
        if (options.storm && storm.radius < Math.PI) { score += simU.dot(storm.center) * 3; }
        if (score > bestScore) { bestScore = score; best = choice; bestSurvive = survive; }
    }
    p.turn = best;
    if (bestSurvive < 5 && p.jumps > 0 && Math.random() < 0.5) { p.jump(); }
}

// ---------------------------------------------------------------- simulation

const headP = new THREE.Vector3();

function step(dt) {
    time += dt;
    storm.radius = options.storm ? stormRadius(time) : Math.PI;
    const stormCos = Math.cos(storm.radius);

    for (const p of players) {
        if (!p.alive) { continue; }

        if (p.human) {
            p.turn = humanTurn(p);
        } else if ((p.botTimer -= dt) <= 0) {
            p.botTimer = 0.1 + Math.random() * 0.06;
            botThink(p);
        }

        steer(p.u, p.h, p.turn * TURN * dt);
        advance(p.u, p.h, SPEED * dt / R);

        if (p.air > 0) {
            p.air -= dt;
            if (p.air <= 0) { p.air = 0; p.last = null; }
        }

        // Printing and holes
        p.printDelay -= dt;
        let printing = p.printDelay <= 0 && !p.airborne;
        if (printing) {
            if (p.holeLeft > 0) {
                p.holeLeft -= dt;
                printing = false;
                if (p.holeLeft <= 0) { p.last = null; }
            } else if ((p.holeIn -= dt) <= 0) {
                p.holeLeft = HOLE_LENGTH;
                p.holeIn = HOLE_EVERY[0] + Math.random() * (HOLE_EVERY[1] - HOLE_EVERY[0]);
                printing = false;
                p.last = null;
            }
        }

        headP.copy(p.u).multiplyScalar(R);

        // Collision (airborne curves fly over everything)
        if (!p.airborne && !debug.god && hash.hit(headP, HIT_DISTANCE, p)) {
            kill(p, 'crashed');
            continue;
        }

        if (printing) {
            if (!p.last) {
                p.joined = false;
                p.last = headP.clone();
                hash.add({ x: headP.x, y: headP.y, z: headP.z, owner: p, index: ++p.pointCount });
            } else if (p.last.distanceTo(headP) >= POINT_SPACING) {
                p.addSegment(p.last, headP);
                p.last.copy(headP);
                hash.add({ x: headP.x, y: headP.y, z: headP.z, owner: p, index: ++p.pointCount });
            }
        }

        // Storm
        if (options.storm && p.u.dot(storm.center) < stormCos) {
            p.storm += dt;
            if (p.storm > STORM_GRACE && !debug.god) { kill(p, 'was eaten by the storm'); }
        } else {
            p.storm = 0;
        }
    }

    const alive = players.filter(p => p.alive);
    if (!roundOver && (alive.length === 0 || (players.length > 1 && alive.length === 1))) {
        roundOver = 3;
        banner.textContent = alive.length ? `${alive[0].name} (${alive[0].colorName}) wins the round` : 'Nobody survives';
    }
}

// ---------------------------------------------------------------- camera

const camDir = new THREE.Vector3(0, 0, 1);
const camUp = new THREE.Vector3(0, 1, 0);
const want = new THREE.Vector3();
const followPos = new THREE.Vector3();
let followInit = false;

function cycleCamera() {
    const order = ['overview', 'follow', 'orbit'];
    setOption('camera', order[(order.indexOf(options.camera) + 1) % order.length]);
}

function updateCamera(dt) {
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const minFov = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * camera.aspect));
    const distance = R / Math.sin(minFov / 2) * 1.08;

    if (options.camera === 'overview') {
        // Aim at the living curves, humans count triple; stay put if they are spread evenly
        want.set(0, 0, 0);
        for (const p of players) { if (p.alive) { want.addScaledVector(p.u, p.human ? 3 : 1); } }
        if (options.storm && storm.radius < Math.PI - 0.01) { want.addScaledVector(storm.center, 6); }
        if (want.lengthSq() > 0.04) { camDir.lerp(want.normalize(), 1 - Math.exp(-dt * 1.2)).normalize(); }
    } else if (options.camera === 'orbit') {
        camDir.applyAxisAngle(camUp, dt * 0.15).normalize();
    }

    if (options.camera === 'follow') {
        const me = players.find(p => p.human && p.alive) || players[0];
        want.copy(me.u).multiplyScalar(R + 30).addScaledVector(me.h, -26);
        if (!followInit) { followPos.copy(want); followInit = true; }
        followPos.lerp(want, 1 - Math.exp(-dt * 3));
        camera.position.copy(followPos);
        camera.up.copy(me.u);
        camera.lookAt(tmpA.copy(me.u).multiplyScalar(R).addScaledVector(me.h, 8));
        camDir.copy(me.u);
    } else {
        followInit = false;
        camUp.addScaledVector(camDir, -camUp.dot(camDir));
        if (camUp.lengthSq() < 1e-4) { camUp.set(0, 1, 0).addScaledVector(camDir, -camDir.y); }
        camUp.normalize();
        camera.position.copy(camDir).multiplyScalar(distance);
        camera.up.copy(camUp);
        camera.lookAt(0, 0, 0);
    }

    insetCamera.position.copy(camDir).multiplyScalar(-R / Math.sin(THREE.MathUtils.degToRad(insetCamera.fov) / 2) * 1.08);
    insetCamera.up.copy(camera.up);
    insetCamera.lookAt(0, 0, 0);
}

// ---------------------------------------------------------------- HUD and options

function setOption(name, value) {
    options[name] = value;
    const el = document.getElementById('opt-' + name);
    if (el) {
        if (el.type === 'checkbox') { el.checked = value; } else { el.value = String(value); }
    }
    if (name === 'p2' || name === 'bots') { setupPlayers(); }
    if (name === 'storm') { newRound(); }
}

for (const name of Object.keys(options)) {
    const el = document.getElementById('opt-' + name);
    if (!el) { continue; }
    el.addEventListener('change', () => {
        const v = el.type === 'checkbox' ? el.checked : (name === 'bots' ? Number(el.value) : el.value);
        setOption(name, v);
        el.blur();
    });
}

function renderHud() {
    const sorted = players.slice().sort((a, b) => b.score - a.score);
    scores.innerHTML = sorted.map(p => {
        const jumps = options.jump ? ' ' + '▲'.repeat(p.alive ? p.jumps : 0) : '';
        return `<div class="${p.alive ? '' : 'dead'}"><span><span class="swatch" style="background:${'#' + p.color.getHexString()}"></span>${p.name}${jumps}</span><span>${p.score}</span></div>`;
    }).join('');
    if (options.storm) {
        const pct = Math.round((1 - Math.cos(storm.radius)) / 2 * 100);
        stormInfo.textContent = `Safe zone: ${pct}% of the planet`;
    } else {
        stormInfo.textContent = '';
    }
    if (flashTimer > 0 && !roundOver) { banner.textContent = flashText; } else if (!roundOver) { banner.textContent = ''; }
}

// ---------------------------------------------------------------- main loop

let width = 0, height = 0;
function resize() {
    width = window.innerWidth; height = window.innerHeight;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

let lastTime = performance.now(), acc = 0, hudTimer = 0;
const insetLabel = document.getElementById('inset-label');

function frame(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    if (roundOver > 0) {
        roundOver -= dt;
        if (roundOver <= 0) { newRound(); }
    } else {
        acc += dt;
        while (acc >= STEP) { step(STEP); acc -= STEP; }
    }
    if (flashTimer > 0) { flashTimer -= dt; }

    for (const p of players) {
        p.updateMeshes();
        p.ghost.visible = options.xray;
        p.headGhost.visible = options.xray && p.alive;
    }
    globeUniforms.uStormC.value.copy(storm.center);
    globeUniforms.uStormCos.value = options.storm && storm.radius < Math.PI - 0.01 ? Math.cos(storm.radius) : -2;

    updateCamera(dt);

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.clear();
    globeUniforms.uLight.value.copy(camera.position);
    renderer.render(scene, camera);

    insetLabel.style.display = options.inset ? 'block' : 'none';
    if (options.inset) {
        const size = Math.round(Math.min(width, height) * 0.3);
        const x = width - size - 12, y = 30;
        renderer.setScissorTest(true);
        renderer.setScissor(x, y, size, size);
        renderer.setViewport(x, y, size, size);
        renderer.setClearColor(0x16161d);
        renderer.clear();
        renderer.setClearColor(0x0d0d12);
        insetCamera.aspect = 1;
        insetCamera.updateProjectionMatrix();
        const ghosts = options.xray;
        players.forEach(p => { p.ghost.visible = false; p.headGhost.visible = false; p.label.visible = false; });
        globeUniforms.uLight.value.copy(insetCamera.position);
        renderer.render(scene, insetCamera);
        players.forEach(p => { p.ghost.visible = ghosts; p.headGhost.visible = ghosts && p.alive; });
        renderer.setScissorTest(false);
    }

    if ((hudTimer -= dt) <= 0) { hudTimer = 0.15; renderHud(); }
    requestAnimationFrame(frame);
}

setupPlayers();
requestAnimationFrame(frame);

// Exposed for automated checks
window.__planet = {
    get players() { return players; }, get time() { return time; }, newRound, setOption, debug,
    skip(seconds) { for (let i = 0; i < seconds / STEP && !roundOver; i++) { step(STEP); } },
};
