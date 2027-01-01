var canvassize = 640;
var canvas;
var ctx;

var sigma = 10;
var beta = 8 / 3;
var rho = 28;

var dt = 0.005;
var stepsperframe = 4;
var maxtrail = 3000;
var deltas = [0, 0.000001, 0.001, 0.1];

// Zwei Bahnen, je {state, trail, color}
var orbits;

var running = true;
var stepcount = 0;

var colorbg;

function initialize() {
    canvas = setupcanvas('chaoscanvas', canvassize, canvassize);
    ctx = canvas.getContext('2d');

    colorbg = cssvar('--bg-end');
    orbits = [{ color: cssvar('--cell-live') }, { color: cssvar('--ant-color') }];

    document.getElementById('start').onclick = togglepause;
    document.getElementById('clear').onclick = resetsimulation;
    document.getElementById('rho').oninput = function () {
        rho = parseFloat(this.value);
        document.getElementById('rhovalue').textContent = rho;
    };
    document.getElementById('delta').oninput = function () {
        document.getElementById('deltavalue').textContent = deltas[this.value];
        resetsimulation();
    };

    resetsimulation();
    animate();
}

function currentdelta() {
    return deltas[parseInt(document.getElementById('delta').value, 10)];
}

function resetsimulation() {
    orbits[0].state = [1, 1, 1];
    orbits[1].state = [1 + currentdelta(), 1, 1];
    orbits.forEach(function (orbit) { orbit.trail = []; });
    stepcount = 0;
    draw();
}

function derivative(s) {
    return [
        sigma * (s[1] - s[0]),
        s[0] * (rho - s[2]) - s[1],
        s[0] * s[1] - beta * s[2]
    ];
}

function step() {
    orbits.forEach(function (orbit) {
        orbit.state = rk4(orbit.state, derivative, dt);
        orbit.trail.push(orbit.state);
        if (orbit.trail.length > maxtrail) orbit.trail.shift();
    });
    stepcount++;
}

// Projektion auf die x-z-Ebene (Schmetterling)
function px(s) {
    return canvassize / 2 + s[0] * (canvassize / 50);
}

function py(s) {
    return canvassize - 30 - s[2] * (canvassize / 60);
}

function drawtrail(trail, color) {
    if (trail.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(px(trail[0]), py(trail[0]));
    for (var i = 1; i < trail.length; i++) {
        ctx.lineTo(px(trail[i]), py(trail[i]));
    }
    ctx.stroke();

    var head = trail[trail.length - 1];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px(head), py(head), 4, 0, 2 * Math.PI);
    ctx.fill();
}

function draw() {
    ctx.fillStyle = colorbg;
    ctx.fillRect(0, 0, canvassize, canvassize);
    ctx.globalAlpha = 0.85;
    orbits.forEach(function (orbit) { drawtrail(orbit.trail, orbit.color); });
    ctx.globalAlpha = 1;

    var a = orbits[0].state;
    var b = orbits[1].state;
    var dist = Math.sqrt(
        Math.pow(a[0] - b[0], 2) +
        Math.pow(a[1] - b[1], 2) +
        Math.pow(a[2] - b[2], 2));
    document.getElementById('info').textContent =
        "Schritte: " + stepcount + " | Abstand der Bahnen: " + dist.toPrecision(3);
}

function animate() {
    if (running) {
        for (var i = 0; i < stepsperframe; i++) {
            step();
        }
        draw();
    }
    requestAnimationFrame(animate);
}

window.onload = initialize;
