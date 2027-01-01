var canvassize = 640;
var canvas;
var ctx;

var samples = 512;
var basestep = 2 * Math.PI / 800;
var maxtrail = 800;

// Koeffizienten, absteigend nach Betrag sortiert: {re, im, freq, amp, phase}
var coefficients = [];
var circlecount = 40;
var speed = 1;
var time = 0;
var trail = [];

var drawing = false;
var userpoints = [];

var running = true;
var colorcircle;
var colortrail;
var colorbg;
var colortext;
var colorradius;

function initialize() {
    canvas = setupcanvas('chaoscanvas', canvassize, canvassize);
    ctx = canvas.getContext('2d');

    colorcircle = cssvar('--accent-hover');
    colortrail = cssvar('--cell-live');
    colorbg = cssvar('--bg-end');
    colortext = cssvar('--text-muted');
    colorradius = cssvar('--text-primary');

    document.getElementById('start').onclick = togglepause;
    document.getElementById('clear').onclick = function () {
        loadpreset(document.getElementById('preset').value);
    };
    document.getElementById('preset').onchange = function () {
        loadpreset(this.value);
    };
    document.getElementById('circles').oninput = function () {
        circlecount = parseInt(this.value, 10);
        document.getElementById('circlesvalue').textContent = circlecount;
        trail = [];
    };
    document.getElementById('speed').oninput = function () {
        speed = parseFloat(this.value);
        document.getElementById('speedvalue').textContent = speed;
    };

    canvas.addEventListener('pointerdown', pointerdown);
    canvas.addEventListener('pointermove', pointermove);
    canvas.addEventListener('pointerup', pointerup);
    canvas.addEventListener('pointercancel', pointerup);

    loadpreset('heart');
    animate();
}

// ---------- Vorlagen ----------

function presetpoints(name) {
    var pts = [];
    var n = 600;
    var i;
    if (name === 'heart') {
        for (i = 0; i < n; i++) {
            var t = 2 * Math.PI * i / n;
            pts.push([
                16 * Math.pow(Math.sin(t), 3) * 11,
                -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 11 + 15
            ]);
        }
    } else if (name === 'star') {
        var corners = [];
        for (i = 0; i < 5; i++) {
            var a = -Math.PI / 2 + i * 4 * Math.PI / 5;
            corners.push([Math.cos(a) * 230, Math.sin(a) * 230]);
        }
        for (i = 0; i < 5; i++) {
            var p = corners[i];
            var q = corners[(i + 1) % 5];
            for (var j = 0; j < 120; j++) {
                pts.push([p[0] + (q[0] - p[0]) * j / 120, p[1] + (q[1] - p[1]) * j / 120]);
            }
        }
    } else {
        for (i = 0; i < n; i++) {
            var u = 2 * Math.PI * i / n;
            var r = 250 * Math.cos(3 * u);
            pts.push([r * Math.cos(u), r * Math.sin(u)]);
        }
    }
    return pts;
}

function loadpreset(name) {
    setcurve(presetpoints(name));
    document.getElementById('info').textContent =
        "Zeichne mit der Maus oder dem Finger eine eigene Kurve ins Bild.";
}

// ---------- Fourier-Transformation ----------

// Gleichmäßig nach Bogenlänge auf n Punkte umrechnen (geschlossene Kurve)
function resample(pts, n) {
    var closed = pts.concat([pts[0]]);
    var lengths = [0];
    for (var i = 1; i < closed.length; i++) {
        var dx = closed[i][0] - closed[i - 1][0];
        var dy = closed[i][1] - closed[i - 1][1];
        lengths.push(lengths[i - 1] + Math.sqrt(dx * dx + dy * dy));
    }
    var total = lengths[lengths.length - 1];
    var out = [];
    var seg = 1;
    for (var k = 0; k < n; k++) {
        var target = total * k / n;
        while (seg < lengths.length - 1 && lengths[seg] < target) seg++;
        var span = lengths[seg] - lengths[seg - 1];
        var f = span > 0 ? (target - lengths[seg - 1]) / span : 0;
        out.push([
            closed[seg - 1][0] + (closed[seg][0] - closed[seg - 1][0]) * f,
            closed[seg - 1][1] + (closed[seg][1] - closed[seg - 1][1]) * f
        ]);
    }
    return out;
}

function setcurve(pts) {
    var s = resample(pts, samples);
    var n = s.length;
    var cx = 0;
    var cy = 0;
    s.forEach(function (p) { cx += p[0]; cy += p[1]; });
    cx /= n;
    cy /= n;

    coefficients = [];
    for (var j = 0; j < n; j++) {
        var re = 0;
        var im = 0;
        for (var m = 0; m < n; m++) {
            var angle = -2 * Math.PI * j * m / n;
            var c = Math.cos(angle);
            var si = Math.sin(angle);
            var x = s[m][0] - cx;
            var y = s[m][1] - cy;
            re += x * c - y * si;
            im += x * si + y * c;
        }
        re /= n;
        im /= n;
        coefficients.push({
            re: re,
            im: im,
            freq: j <= n / 2 ? j : j - n,
            amp: Math.sqrt(re * re + im * im),
            phase: Math.atan2(im, re)
        });
    }
    coefficients.sort(function (a, b) { return b.amp - a.amp; });
    time = 0;
    trail = [];
}

// ---------- Zeichnen per Maus ----------

function canvaspoint(e) {
    var rect = canvas.getBoundingClientRect();
    return [
        (e.clientX - rect.left) * canvassize / rect.width - canvassize / 2,
        (e.clientY - rect.top) * canvassize / rect.height - canvassize / 2
    ];
}

function pointerdown(e) {
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    userpoints = [canvaspoint(e)];
    trail = [];
}

function pointermove(e) {
    if (!drawing) return;
    userpoints.push(canvaspoint(e));
}

function pointerup() {
    if (!drawing) return;
    drawing = false;
    if (userpoints.length >= 8) {
        setcurve(userpoints);
        document.getElementById('info').textContent = "Eigene Kurve aus " + userpoints.length + " Punkten.";
    }
    userpoints = [];
}

// ---------- Animation ----------

function tip(count, t) {
    var x = canvassize / 2;
    var y = canvassize / 2;
    var path = [[x, y]];
    for (var i = 0; i < count; i++) {
        var c = coefficients[i];
        x += c.amp * Math.cos(c.freq * t + c.phase);
        y += c.amp * Math.sin(c.freq * t + c.phase);
        path.push([x, y]);
    }
    return path;
}

function draw() {
    ctx.fillStyle = colorbg;
    ctx.fillRect(0, 0, canvassize, canvassize);

    if (drawing) {
        ctx.strokeStyle = colortext;
        ctx.lineWidth = 2;
        ctx.beginPath();
        userpoints.forEach(function (p, i) {
            var x = p[0] + canvassize / 2;
            var y = p[1] + canvassize / 2;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        return;
    }

    var count = Math.min(circlecount, coefficients.length);
    var path = tip(count, time);

    ctx.lineWidth = 1;
    for (var i = 0; i < count; i++) {
        var r = coefficients[i].amp;
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = colorcircle;
        ctx.beginPath();
        ctx.arc(path[i][0], path[i][1], r, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = colorradius;
        ctx.beginPath();
        ctx.moveTo(path[i][0], path[i][1]);
        ctx.lineTo(path[i + 1][0], path[i + 1][1]);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    var head = path[path.length - 1];
    if (trail.length > 1) {
        ctx.strokeStyle = colortrail;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(trail[0][0], trail[0][1]);
        for (var k = 1; k < trail.length; k++) ctx.lineTo(trail[k][0], trail[k][1]);
        ctx.lineTo(head[0], head[1]);
        ctx.stroke();
    }
    ctx.fillStyle = colortrail;
    ctx.beginPath();
    ctx.arc(head[0], head[1], 4, 0, 2 * Math.PI);
    ctx.fill();
}

function animate() {
    if (running && !drawing && coefficients.length > 0) {
        var count = Math.min(circlecount, coefficients.length);
        var path = tip(count, time);
        trail.push(path[path.length - 1]);
        while (trail.length > maxtrail / speed) trail.shift();
        time += basestep * speed;
        if (time > 2 * Math.PI) time -= 2 * Math.PI;
    }
    draw();
    requestAnimationFrame(animate);
}

window.onload = initialize;
