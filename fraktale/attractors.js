var canvassize = 640;
var canvas;
var ctx;
var image;

var density;
var maxdensity = 0;
var totalpoints = 0;

// Zustand des laufenden Punktes
var point;   // [x, y, z]

// Sichtfenster in Weltkoordinaten
var minx;
var maxx;
var miny;
var maxy;

var running = true;

// Je Typ: Parameternamen mit Grenzen, Vorlagen, Iterationsschritt und Rechenaufwand.
// step bekommt den Punkt [x, y, z] und die Parameter und liefert den nächsten Punkt.
var kinds = {
    clifford: {
        names: ['a', 'b', 'c', 'd'],
        min: -3, max: 3, step: 0.01,
        presets: {
            'Schmetterling': [-1.4, 1.6, 1.0, 0.7],
            'Seidenband': [-1.7, 1.3, -0.1, -1.21],
            'Koralle': [1.5, -1.8, 1.6, 0.9],
            'Wirbel': [-1.8, -2.0, -0.5, -0.9]
        },
        next: function (s, p) {
            return [
                Math.sin(p.a * s[1]) + p.c * Math.cos(p.a * s[0]),
                Math.sin(p.b * s[0]) + p.d * Math.cos(p.b * s[1]),
                s[2]
            ];
        },
        random: randomsymmetric,
        warmup: 100,
        sample: 5000,
        perframe: 150000
    },
    dejong: {
        names: ['a', 'b', 'c', 'd'],
        min: -3, max: 3, step: 0.01,
        presets: {
            'Blüte': [1.4, -2.3, 2.4, -2.1],
            'Spitze': [-2.0, -2.0, -1.2, 2.0],
            'Schleier': [2.01, -2.53, 1.61, -0.33],
            'Kristall': [-2.24, 0.43, -0.65, -2.43]
        },
        next: function (s, p) {
            return [
                Math.sin(p.a * s[1]) - Math.cos(p.b * s[0]),
                Math.sin(p.c * s[0]) - Math.cos(p.d * s[1]),
                s[2]
            ];
        },
        random: randomsymmetric,
        warmup: 100,
        sample: 5000,
        perframe: 150000
    },
    roessler: {
        names: ['a', 'b', 'c'],
        min: 0.05, max: 10, step: 0.05,
        presets: {
            'Klassisch': [0.2, 0.2, 5.7],
            'Periode 2': [0.2, 0.2, 3.5],
            'Band': [0.1, 0.1, 14]
        },
        // Runge-Kutta 4. Ordnung, gezeichnet wird die Projektion auf die x-y-Ebene
        next: function (s, p) {
            return rk4(s, function (t) {
                return [-t[1] - t[2], t[0] + p.a * t[1], p.b + t[2] * (t[0] - p.c)];
            }, 0.03);
        },
        random: function () {
            return [0.1 + Math.random() * 0.3, 0.1 + Math.random() * 0.3, 3 + Math.random() * 11];
        },
        warmup: 5000,
        sample: 20000,
        perframe: 30000
    }
};

var kind = 'clifford';
var params = {};   // Werte nach Parametername, z.B. params.a

var palettes = {
    fire: [[0, 0, 0], [60, 8, 4], [160, 30, 10], [255, 120, 20], [255, 220, 120], [255, 255, 245]],
    ice: [[0, 0, 0], [6, 20, 60], [20, 80, 160], [60, 190, 230], [190, 245, 255], [255, 255, 255]],
    neon: [[0, 0, 0], [40, 10, 80], [150, 30, 190], [255, 60, 170], [46, 230, 166], [240, 255, 250]]
};
var lut;

function initialize() {
    canvas = setupcanvas('chaoscanvas', canvassize, canvassize);
    ctx = canvas.getContext('2d');
    image = ctx.createImageData(canvassize, canvassize);

    document.getElementById('start').onclick = togglepause;
    document.getElementById('clear').onclick = resetsimulation;
    document.getElementById('random').onclick = randomparams;
    document.getElementById('kind').onchange = function () {
        kind = this.value;
        buildpresets();
        buildparams();
        resetsimulation();
    };
    document.getElementById('preset').onchange = function () {
        setparams(kinds[kind].presets[this.value]);
        buildparams();
        resetsimulation();
    };
    document.getElementById('palette').onchange = function () {
        lut = buildlut(palettes[this.value]);
        render();
    };

    lut = buildlut(palettes.fire);
    buildpresets();
    buildparams();
    resetsimulation();
    animate();
}

// Werte in der Reihenfolge von names übernehmen
function setparams(values) {
    params = {};
    kinds[kind].names.forEach(function (name, i) {
        params[name] = values[i];
    });
}

function buildpresets() {
    var select = document.getElementById('preset');
    select.innerHTML = '';
    var names = Object.keys(kinds[kind].presets);
    names.forEach(function (name) {
        var option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        select.appendChild(option);
    });
    setparams(kinds[kind].presets[names[0]]);
}

function buildparams() {
    var box = document.getElementById('params');
    box.innerHTML = '';
    var def = kinds[kind];
    def.names.forEach(function (name) {
        var label = document.createElement('label');
        var span = document.createElement('span');
        span.textContent = params[name].toFixed(2);
        label.appendChild(document.createTextNode(name + ': '));
        label.appendChild(span);
        var input = document.createElement('input');
        input.type = 'range';
        input.min = def.min;
        input.max = def.max;
        input.step = def.step;
        input.value = params[name];
        input.oninput = function () {
            params[name] = parseFloat(this.value);
            span.textContent = params[name].toFixed(2);
            resetsimulation();
        };
        label.appendChild(input);
        box.appendChild(label);
    });
}

// Zufallswerte zwischen -2,5 und 2,5
function randomsymmetric() {
    return this.names.map(function () {
        return Math.round((Math.random() * 5 - 2.5) * 100) / 100;
    });
}

function randomparams() {
    setparams(kinds[kind].random());
    buildparams();
    resetsimulation();
}

// ---------- Iteration ----------

function next() {
    point = kinds[kind].next(point, params);
}

function resetsimulation() {
    density = new Uint32Array(canvassize * canvassize);
    maxdensity = 0;
    totalpoints = 0;
    point = [0.1, 0.1, 0.1];

    // Einlaufphase, dann Sichtfenster aus einer Stichprobe bestimmen
    var def = kinds[kind];
    for (var i = 0; i < def.warmup; i++) next();
    minx = miny = Infinity;
    maxx = maxy = -Infinity;
    for (var j = 0; j < def.sample; j++) {
        next();
        if (!isFinite(point[0]) || !isFinite(point[1])) break;
        minx = Math.min(minx, point[0]);
        maxx = Math.max(maxx, point[0]);
        miny = Math.min(miny, point[1]);
        maxy = Math.max(maxy, point[1]);
    }
    if (!isFinite(minx + maxx + miny + maxy) || maxx - minx < 1e-6 || maxy - miny < 1e-6) {
        minx = miny = -1;
        maxx = maxy = 1;
    }
    // Quadratisch und mit Rand
    var cx = (minx + maxx) / 2;
    var cy = (miny + maxy) / 2;
    var half = Math.max(maxx - minx, maxy - miny) / 2 * 1.08;
    minx = cx - half;
    maxx = cx + half;
    miny = cy - half;
    maxy = cy + half;
    render();
}

function accumulate(count) {
    var scale = canvassize / (maxx - minx);
    var added = 0;
    for (var i = 0; i < count; i++) {
        next();
        var ix = Math.floor((point[0] - minx) * scale);
        var iy = Math.floor((point[1] - miny) * scale);
        if (ix < 0 || ix >= canvassize || iy < 0 || iy >= canvassize) continue;
        var idx = iy * canvassize + ix;
        var v = ++density[idx];
        if (v > maxdensity) maxdensity = v;
        added++;
    }
    totalpoints += added;
}

// Logarithmische Dichte-Färbung
function render() {
    var data = image.data;
    var norm = maxdensity > 0 ? 255 / Math.log(1 + maxdensity) : 0;
    for (var i = 0; i < density.length; i++) {
        var li = density[i] === 0 ? 0 : Math.floor(Math.log(1 + density[i]) * norm);
        var o = i * 4;
        data[o] = lut[li * 3];
        data[o + 1] = lut[li * 3 + 1];
        data[o + 2] = lut[li * 3 + 2];
        data[o + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    document.getElementById('info').textContent =
        "Punkte: " + totalpoints.toLocaleString('de-DE') + " | maximale Dichte: " + maxdensity;
}

var maxpoints = 30000000;

function animate() {
    if (running && totalpoints < maxpoints) {
        accumulate(kinds[kind].perframe);
        render();
    }
    requestAnimationFrame(animate);
}

window.onload = initialize;
