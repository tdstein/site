// Adapted from createRunner in tdstein/site. Render the same model from behind.
function createRunner() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 312;
    const context = canvas.getContext("2d");
    const size = canvas.width;
    const resolution = size / 104;
    const frame = context.createImageData(size, size);
    const pixels = new Uint32Array(frame.data.buffer);
    const depth = new Float32Array(pixels.length);
    const colors = getComputedStyle(document.documentElement);
    context.fillStyle = colors.getPropertyValue("--lime");
    context.fillRect(0, 0, 1, 1);
    context.fillStyle = colors.getPropertyValue("--blue");
    context.fillRect(1, 0, 1, 1);
    const [lime, blue] = new Uint32Array(context.getImageData(0, 0, 2, 1).data.buffer);

    // Draw only the nearest surface along each camera ray.
    function sphere(x, y, z, radius, color) {
        const left = Math.ceil(x - radius);
        const right = Math.floor(x + radius);
        const bottom = Math.floor(y + radius);
        for (let row = Math.ceil(y - radius); row <= bottom; row++) {
            const span = radius * radius - (row - y) ** 2;
            for (let col = left; col <= right; col++) {
                const square = span - (col - x) ** 2;
                if (square < 0) continue;
                const front = z + Math.sqrt(square);
                const index = row * size + col;
                if (front > depth[index]) {
                    depth[index] = front;
                    pixels[index] = color;
                }
            }
        }
    }

    return function draw(distance, bend = 0, turn = 0, bank = 0, idle = null, slope = 0) {
        depth.fill(-Infinity);
        pixels.fill(0);
        const phase = distance * 2 * Math.PI / 50;
        const bounce = Math.cos(2 * phase);
        const pitch = 0.05 * Math.sin(phase) - slope;
        const ct = Math.cos(turn);
        const st = Math.sin(turn);
        const cb = Math.cos(bank);
        const sb = Math.sin(bank);

        // Local axes are nose, paws and flank. Roll around the spine,
        // then pitch the camera down to show the back and paws.
        function project([x, y, z, radius]) {
            const forward = x * Math.cos(pitch) - y * Math.sin(pitch);
            const down = y * Math.cos(pitch) + x * Math.sin(pitch) + 3 + bend - 1.6 * bounce;
            const side = down * sb + z * cb;
            const vertical = down * cb - z * sb;
            const depthAxis = forward * st + side * ct;
            const tilt = 0.36;
            return [
                size / 2 + resolution * (forward * ct - side * st),
                size / 2 + resolution * (vertical * Math.cos(tilt) + depthAxis * Math.sin(tilt)),
                resolution * (depthAxis * Math.cos(tilt) - vertical * Math.sin(tilt)),
                resolution * radius
            ];
        }

        // Sweep a changing radius between joints to form rounded volumes.
        function limb(start, end, color = lime) {
            const [x, y, z, r] = project(start);
            if (!end) return sphere(x, y, z, r, color);
            const [u, v, w, s] = project(end);
            const steps = Math.max(1, Math.ceil(Math.hypot(u - x, v - y, w - z) / resolution));
            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                sphere(x + (u - x) * t, y + (v - y) * t, z + (w - z) * t, r + (s - r) * t, color);
            }
        }

        limb([-19, 0, 0, 12], [14, 0, 0, 11]);
        const wag = Math.sin(idle ?? phase * 2);
        const tail = [-34, -5 - 3 * wag, 4 * wag, 5];
        limb([-25, -1, 0, 5], tail);
        limb(tail, [-34, -12 - 3 * wag, 5 * wag, 3.5]);

        for (const side of [-1, 1]) {
            limb([-15, -3, side * 7, 5.6], [1, -3, side * 7, 4.8], blue);
            for (const hip of [-19, 16]) {
                const swing = phase + (side < 0 ? 0.95 : 0) + (hip > 0 ? Math.PI : 0);
                const angle = idle === null ? 0.66 * Math.cos(swing) : 0;
                const x = hip - 16 * Math.sin(angle);
                const y = 4 + (16 - bend) * Math.cos(angle) - (idle === null ? 3 * Math.max(0, Math.sin(swing)) : 0);
                const z = side * 6;
                limb([hip, 4, z, 5.5], [x, y, z, 4]);
                limb([x, y, z, 4], [x + 4, y + 1, z, 3.5]);
            }
        }

        // A narrow collar keeps the neck legible from the chase camera.
        limb([10, -4, -6, 6.3], [10, -4, 6, 6.3], blue);
        const h = -9 + (idle === null ? bounce : Math.cos(idle)*.65);
        limb([15, -4, 0, 11], [21, h, 0, 13]);
        for (const side of [-1, 1]) {
            limb([19, h - 8, side * 8, 6.5], [16, h - 20, side * 13, 3]);
            limb([23, h - 10, side * 8, 3.5], [19, h - 18, side * 12, 1.5], blue);
            limb([31, h - 1, side * 7.5, 2.5], null, blue);
        }
        limb([29, h + 5, 0, 8], [35, h + 5, 0, 5]);
        limb([38, h + 3, -1, 2.5], [38, h + 3, 1, 2.5], blue);

        // Ink the silhouette and the edges where one body part hides another.
        for (let i = 0; i < pixels.length; i++) {
            if (!pixels[i]) {
                const border = 2 * resolution;
                if (depth[i - border] > -Infinity || depth[i + border] > -Infinity ||
                    depth[i - size * border] > -Infinity || depth[i + size * border] > -Infinity) {
                    pixels[i] = blue;
                }
                continue;
            }
            const edge = depth[i] - 4 * resolution;
            if (depth[i - resolution] < edge || depth[i + resolution] < edge ||
                depth[i - size * resolution] < edge || depth[i + size * resolution] < edge) {
                pixels[i] = blue;
            }
        }
        context.putImageData(frame, 0, 0);
        return canvas;
    };
}
