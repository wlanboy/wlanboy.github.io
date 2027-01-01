// Gemeinsame Helfer für die Simulationsseiten

function cssvar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function setupcanvas(id, width, height) {
    var element = document.getElementById(id);
    element.width = width;
    element.height = height;
    return element;
}

// Farbtabelle mit 256 Einträgen (RGB), linear zwischen den Stützfarben
function buildlut(stops) {
    var lut = new Uint8ClampedArray(256 * 3);
    for (var i = 0; i < 256; i++) {
        var t = i / 255 * (stops.length - 1);
        var k = Math.min(Math.floor(t), stops.length - 2);
        var f = t - k;
        for (var c = 0; c < 3; c++) {
            lut[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f;
        }
    }
    return lut;
}

function addscaled(s, d, f) {
    return [s[0] + d[0] * f, s[1] + d[1] * f, s[2] + d[2] * f];
}

// Runge-Kutta 4. Ordnung für Zustände mit drei Komponenten
function rk4(s, derivative, dt) {
    var k1 = derivative(s);
    var k2 = derivative(addscaled(s, k1, dt / 2));
    var k3 = derivative(addscaled(s, k2, dt / 2));
    var k4 = derivative(addscaled(s, k3, dt));
    return [
        s[0] + dt / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
        s[1] + dt / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
        s[2] + dt / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    ];
}

// Klick-Handler für Pause/Weiter; die Seite definiert die globale Variable running
function togglepause() {
    running = !running;
    this.innerHTML = running ? "Pause" : "Weiter";
}
