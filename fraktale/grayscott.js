var canvassize = 640;
var gridsize = 256;
var canvas;
var ctx;
var buffer;
var bufferctx;
var image;

var du = 0.2097;
var dv = 0.105;
var feed = 0.0545;
var kill = 0.062;
var stepsperframe = 8;

var u;
var v;
var u2;
var v2;
var generation = 0;

var running = true;
var painting = false;
var lut;

var presets = {
    coral: [0.0545, 0.062],
    spots: [0.035, 0.065],
    maze: [0.029, 0.057],
    mitosis: [0.0367, 0.0649],
    worms: [0.078, 0.061]
};

var palettes = {
    ocean: [[6, 10, 28], [14, 50, 110], [30, 150, 190], [120, 235, 205], [250, 255, 235]],
    fire: [[0, 0, 0], [70, 10, 20], [200, 50, 20], [255, 170, 40], [255, 250, 210]],
    mono: [[8, 8, 12], [90, 92, 105], [180, 182, 195], [245, 246, 250], [255, 255, 255]]
};

function initialize() {
    initcanvas();
    initcontrols();
    initpainting();

    lut = buildlut(palettes.ocean);
    resetsimulation();
    animate();
}

function initcanvas() {
    canvas = setupcanvas('chaoscanvas', canvassize, canvassize);
    ctx = canvas.getContext('2d');
    buffer = document.createElement('canvas');
    buffer.width = gridsize;
    buffer.height = gridsize;
    bufferctx = buffer.getContext('2d');
    image = bufferctx.createImageData(gridsize, gridsize);

    u = new Float32Array(gridsize * gridsize);
    v = new Float32Array(gridsize * gridsize);
    u2 = new Float32Array(gridsize * gridsize);
    v2 = new Float32Array(gridsize * gridsize);
}

function initcontrols() {
    document.getElementById('start').onclick = togglepause;
    document.getElementById('clear').onclick = resetsimulation;
    document.getElementById('preset').onchange = function () {
        setparams(presets[this.value][0], presets[this.value][1]);
        resetsimulation();
    };
    document.getElementById('palette').onchange = function () {
        lut = buildlut(palettes[this.value]);
        render();
    };
    document.getElementById('speed').oninput = function () {
        stepsperframe = parseInt(this.value, 10);
        document.getElementById('speedvalue').textContent = stepsperframe;
    };
    document.getElementById('feed').oninput = function () {
        feed = parseFloat(this.value);
        document.getElementById('fvalue').textContent = feed.toFixed(4);
    };
    document.getElementById('kill').oninput = function () {
        kill = parseFloat(this.value);
        document.getElementById('kvalue').textContent = kill.toFixed(4);
    };
}

function initpainting() {
    canvas.addEventListener('pointerdown', function (e) {
        painting = true;
        canvas.setPointerCapture(e.pointerId);
        paint(e);
    });
    canvas.addEventListener('pointermove', function (e) {
        if (painting) paint(e);
    });
    canvas.addEventListener('pointerup', function () { painting = false; });
    canvas.addEventListener('pointercancel', function () { painting = false; });
}

function setparams(f, k) {
    feed = f;
    kill = k;
    document.getElementById('feed').value = f;
    document.getElementById('kill').value = k;
    document.getElementById('fvalue').textContent = f.toFixed(4);
    document.getElementById('kvalue').textContent = k.toFixed(4);
}

// Runden Keim aus V in die Mischung setzen
function seed(cx, cy, r) {
    for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r * r) continue;
            var x = (cx + dx + gridsize) % gridsize;
            var y = (cy + dy + gridsize) % gridsize;
            u[y * gridsize + x] = 0.5;
            v[y * gridsize + x] = 0.25 + Math.random() * 0.05;
        }
    }
}

function resetsimulation() {
    u.fill(1);
    v.fill(0);
    generation = 0;
    var mid = gridsize / 2;
    seed(mid, mid, 6);
    for (var i = 0; i < 12; i++) {
        seed(Math.floor(Math.random() * gridsize), Math.floor(Math.random() * gridsize), 3);
    }
    render();
}

function paint(e) {
    var rect = canvas.getBoundingClientRect();
    var cx = Math.floor((e.clientX - rect.left) / rect.width * gridsize);
    var cy = Math.floor((e.clientY - rect.top) / rect.height * gridsize);
    seed(cx, cy, 3);
}

// ---------- Simulation ----------

function step() {
    var n = gridsize;
    for (var y = 0; y < n; y++) {
        var up = ((y + n - 1) % n) * n;
        var row = y * n;
        var down = ((y + 1) % n) * n;
        for (var x = 0; x < n; x++) {
            var l = (x + n - 1) % n;
            var r = (x + 1) % n;
            var i = row + x;
            var uc = u[i];
            var vc = v[i];
            // 9-Punkt-Laplace: Nachbarn 0,2 und Diagonalen 0,05
            var lapu = 0.2 * (u[row + l] + u[row + r] + u[up + x] + u[down + x]) +
                0.05 * (u[up + l] + u[up + r] + u[down + l] + u[down + r]) - uc;
            var lapv = 0.2 * (v[row + l] + v[row + r] + v[up + x] + v[down + x]) +
                0.05 * (v[up + l] + v[up + r] + v[down + l] + v[down + r]) - vc;
            var uvv = uc * vc * vc;
            u2[i] = uc + du * lapu - uvv + feed * (1 - uc);
            v2[i] = vc + dv * lapv + uvv - (feed + kill) * vc;
        }
    }
    var tu = u; u = u2; u2 = tu;
    var tv = v; v = v2; v2 = tv;
    generation++;
}

function render() {
    var data = image.data;
    for (var i = 0; i < v.length; i++) {
        var level = Math.max(0, Math.min(255, Math.floor(v[i] * 2.6 * 255)));
        var o = i * 4;
        data[o] = lut[level * 3];
        data[o + 1] = lut[level * 3 + 1];
        data[o + 2] = lut[level * 3 + 2];
        data[o + 3] = 255;
    }
    bufferctx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(buffer, 0, 0, canvassize, canvassize);
    document.getElementById('info').textContent =
        "Schritte: " + generation + " | Klicken oder Ziehen setzt neue Keime";
}

function animate() {
    if (running) {
        for (var i = 0; i < stepsperframe; i++) step();
    }
    render();
    requestAnimationFrame(animate);
}

window.onload = initialize;
