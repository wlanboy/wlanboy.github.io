var canvassize = 640;
var canvas;
var ctx;

var goldenangle = 180 * (3 - Math.sqrt(5));   // 137,5077...°

var mode = 'sunflower';
var count = 1200;
var angle = goldenangle;
var squares = 12;

// Wachstum: wie viele Punkte bzw. Quadrate gerade sichtbar sind
var shown = 0;
var running = true;

var colorbg;
var colortext;
var colorspiral;

function initialize() {
    canvas = setupcanvas('chaoscanvas', canvassize, canvassize);
    ctx = canvas.getContext('2d');

    colorbg = cssvar('--bg-end');
    colortext = cssvar('--text-muted');
    colorspiral = cssvar('--spiral-color');

    document.getElementById('start').onclick = togglepause;
    document.getElementById('clear').onclick = function () { shown = 0; };
    document.getElementById('golden').onclick = function () {
        setangle(goldenangle);
    };
    document.getElementById('mode').onchange = function () {
        mode = this.value;
        Object.keys(modes).forEach(function (name) {
            toggle(name + '-only', name === mode);
        });
        shown = 0;
    };
    document.getElementById('count').oninput = function () {
        count = parseInt(this.value, 10);
        document.getElementById('countvalue').textContent = count;
        shown = count;
    };
    document.getElementById('angle').oninput = function () {
        setangle(parseFloat(this.value));
    };
    document.getElementById('squares').oninput = function () {
        squares = parseInt(this.value, 10);
        document.getElementById('squaresvalue').textContent = squares;
        shown = squares;
    };

    animate();
}

function toggle(cls, visible) {
    var items = document.getElementsByClassName(cls);
    for (var i = 0; i < items.length; i++) items[i].hidden = !visible;
}

function setangle(value) {
    angle = value;
    document.getElementById('angle').value = value;
    document.getElementById('anglevalue').textContent = value.toFixed(3) + '°';
    shown = count;
}

// ---------- Sonnenblume ----------

function drawsunflower() {
    var c = canvassize / 2 / Math.sqrt(count) * 0.98;
    var rad = angle * Math.PI / 180;
    var size = Math.max(1.6, Math.min(5, c * 0.55));
    for (var i = 1; i <= shown; i++) {
        var r = c * Math.sqrt(i);
        var a = i * rad;
        var t = i / count;
        ctx.fillStyle = 'hsl(' + (45 + 110 * t) + ', 85%, ' + (62 - 12 * t) + '%)';
        ctx.beginPath();
        ctx.arc(canvassize / 2 + r * Math.cos(a), canvassize / 2 + r * Math.sin(a), size, 0, 2 * Math.PI);
        ctx.fill();
    }
    var deg = angle.toFixed(3);
    document.getElementById('info').textContent = Math.abs(angle - goldenangle) < 0.0005
        ? "Goldener Winkel " + deg + "°: gleichmäßig verteilte Punkte, sichtbar als Spiralen in beide Richtungen"
        : "Winkel " + deg + "°: rationale Winkel erzeugen Speichen mit Lücken";
}

// ---------- Fibonacci-Spirale ----------

// Quadrate mit Fibonacci-Seitenlängen, jedes an eine Seite des bisherigen Rechtecks gelegt
function fibonaccilayout(n) {
    var list = [];
    var box = { x0: 0, y0: 0, x1: 1, y1: 1 };
    var a = 1;
    var b = 1;
    list.push({ x: 0, y: 0, s: 1, touch: null });
    for (var k = 2; k <= n; k++) {
        var s = b;
        var dir = (k - 2) % 4;      // rechts, oben, links, unten
        var sq;
        if (dir === 0) {
            sq = { x: box.x1, y: box.y0, s: s, touch: 'x0' };
            box.x1 += s;
        } else if (dir === 1) {
            sq = { x: box.x0, y: box.y0 - s, s: s, touch: 'y1' };
            box.y0 -= s;
        } else if (dir === 2) {
            sq = { x: box.x0 - s, y: box.y0, s: s, touch: 'x1' };
            box.x0 -= s;
        } else {
            sq = { x: box.x0, y: box.y1, s: s, touch: 'y0' };
            box.y1 += s;
        }
        list.push(sq);
        var sum = a + b;
        a = b;
        b = sum;
    }
    return { squares: list, box: box };
}

function corners(sq) {
    return [
        [sq.x, sq.y], [sq.x + sq.s, sq.y],
        [sq.x + sq.s, sq.y + sq.s], [sq.x, sq.y + sq.s]
    ];
}

// Ordnet jedem Quadrat den Viertelkreis zu: Start, Mittelpunkt, Ende
function fibonacciarcs(list) {
    var arcs = [];
    var start = [0, 0];
    list.forEach(function (sq, i) {
        var center;
        var end;
        if (i === 0) {
            center = [0, 1];
            end = [1, 1];
        } else {
            var cs = corners(sq);
            var adjacent = cs.filter(function (p) {
                return Math.abs(Math.abs(p[0] - start[0]) + Math.abs(p[1] - start[1]) - sq.s) < 1e-9;
            });
            center = adjacent.filter(function (p) {
                if (sq.touch === 'x0') return p[0] === sq.x;
                if (sq.touch === 'x1') return p[0] === sq.x + sq.s;
                if (sq.touch === 'y0') return p[1] === sq.y;
                return p[1] === sq.y + sq.s;
            })[0];
            end = cs.filter(function (p) {
                return Math.abs(Math.abs(p[0] - center[0]) + Math.abs(p[1] - center[1]) - sq.s) < 1e-9 &&
                    (p[0] !== start[0] || p[1] !== start[1]);
            })[0];
        }
        arcs.push({ start: start, center: center, end: end, r: sq.s });
        start = end;
    });
    return arcs;
}

function fibonaccinumbers(n) {
    var f = [1, 1];
    for (var i = 2; i < n; i++) f.push(f[i - 1] + f[i - 2]);
    return f;
}

// Abbildung der Layout-Koordinaten auf den Canvas
function fitbox(box) {
    var w = box.x1 - box.x0;
    var h = box.y1 - box.y0;
    var margin = 24;
    var scale = (canvassize - 2 * margin) / Math.max(w, h);
    return {
        scale: scale,
        ox: (canvassize - w * scale) / 2 - box.x0 * scale,
        oy: (canvassize - h * scale) / 2 - box.y0 * scale
    };
}

function drawsquares(list, n, fit) {
    var labels = fibonaccinumbers(n);
    for (var k = 0; k < n; k++) {
        var sq = list[k];
        var x = fit.ox + sq.x * fit.scale;
        var y = fit.oy + sq.y * fit.scale;
        var side = sq.s * fit.scale;
        ctx.fillStyle = 'hsla(' + (160 - k * 14) + ', 70%, 55%, 0.16)';
        ctx.fillRect(x, y, side, side);
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = colortext;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, side, side);
        ctx.globalAlpha = 1;
        if (side > 18) {
            ctx.fillStyle = colortext;
            ctx.font = Math.min(26, side * 0.3) + 'px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(labels[k], x + side / 2, y + side / 2);
        }
    }
}

function drawspiral(arcs, n, fit) {
    var ox = fit.ox;
    var oy = fit.oy;
    var scale = fit.scale;
    ctx.strokeStyle = colorspiral;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var m = 0; m < n; m++) {
        var arc = arcs[m];
        var a1 = Math.atan2(arc.start[1] - arc.center[1], arc.start[0] - arc.center[0]);
        var a2 = Math.atan2(arc.end[1] - arc.center[1], arc.end[0] - arc.center[0]);
        var diff = a2 - a1;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        if (m === 0) ctx.moveTo(ox + arc.start[0] * scale, oy + arc.start[1] * scale);
        ctx.arc(ox + arc.center[0] * scale, oy + arc.center[1] * scale, arc.r * scale, a1, a2, diff < 0);
    }
    ctx.stroke();
}

function showratio(n) {
    var f = fibonaccinumbers(n + 1);
    document.getElementById('info').textContent = n >= 3
        ? "Quadrate: " + n + " | F(" + (n + 1) + ") / F(" + n + ") = " + (f[n] / f[n - 1]).toFixed(6) + " (Goldener Schnitt 1,618034)"
        : "Quadrate: " + n;
}

function drawfibonacci() {
    var n = Math.max(1, Math.min(squares, Math.floor(shown)));
    var layout = fibonaccilayout(squares);
    var fit = fitbox(layout.box);
    drawsquares(layout.squares, n, fit);
    drawspiral(fibonacciarcs(layout.squares), n, fit);
    showratio(n);
}

// ---------- Animation ----------

// Je Ansicht: Zielgröße, Wachstum pro Frame und Zeichenfunktion
var modes = {
    sunflower: {
        target: function () { return count; },
        // ganze Punkte, deshalb abgerundet
        grow: function (value, target) {
            return Math.floor(Math.min(target, value + Math.max(1, target / 240)));
        },
        draw: drawsunflower
    },
    fibonacci: {
        target: function () { return squares; },
        grow: function (value, target) { return Math.min(target, value + 0.04); },
        draw: drawfibonacci
    }
};

function draw() {
    ctx.fillStyle = colorbg;
    ctx.fillRect(0, 0, canvassize, canvassize);
    modes[mode].draw();
}

function animate() {
    var target = modes[mode].target();
    if (running && shown < target) {
        shown = modes[mode].grow(shown, target);
    }
    draw();
    requestAnimationFrame(animate);
}

window.onload = initialize;
