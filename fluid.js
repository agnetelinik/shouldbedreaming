/* Shared by background.js and wordmark.js: a small WebGL helper and the wake
   the cursor leaves behind it. */
const Fluid = (() => {
  const COUNT = 12;      // swirls alive at once
  const INTERVAL = 0.2;  // seconds between swirls
  const LIFE = COUNT * INTERVAL;

  // Each swirl is an incompressible push: it carries what is in front of the
  // cursor along, and curls back on both sides.
  const GLSL = `
    uniform vec4 wake[${COUNT}];      // position, push
    uniform float wakeSize[${COUNT}];

    vec2 flow(vec2 p) {
      vec2 sum = vec2(0.0);
      for (int i = 0; i < ${COUNT}; i++) {
        vec2 d = p - wake[i].xy, v = wake[i].zw;
        float r2 = wakeSize[i] * wakeSize[i];
        float g = exp(-dot(d, d) / r2);
        float turn = 2.0 * (v.x * d.y - v.y * d.x) / r2;
        sum += g * (v + turn * vec2(-d.y, d.x));
      }
      return sum;
    }
  `;

  // Lengths are in whatever unit the caller's shader uses.
  function createWake({ size, spread, strength, limit }) {
    const swirls = Array.from({ length: COUNT }, () => ({ x: 0, y: 0, vx: 0, vy: 0, born: -Infinity }));
    const data = new Float32Array(COUNT * 4);
    const sizes = new Float32Array(COUNT).fill(size);
    let next = 0, last = null, at = null;

    // Reuses the oldest swirl, unless it is still strong enough to be missed.
    function push(x, y, vx, vy, now) {
      if (now - swirls[next].born < LIFE * 0.75) return;
      swirls[next] = { x, y, vx, vy, born: now };
      next = (next + 1) % COUNT;
    }

    return {
      move(x, y) { at = { x, y }; },
      leave() { at = last = null; },
      // A drop: the surface parts in two directions from one point.
      tap(x, y, now) {
        const angle = Math.random() * Math.PI, out = limit * 0.9, gap = size * 0.45;
        for (const side of [1, -1]) {
          const dx = Math.cos(angle) * side, dy = Math.sin(angle) * side;
          push(x + dx * gap, y + dy * gap, dx * out, dy * out, now);
        }
      },
      // Returns true while anything is still moving.
      update(now) {
        if (at && !last) last = { ...at, time: now };
        if (at && now - last.time >= INTERVAL) {
          const seconds = Math.min(now - last.time, 0.4);
          let vx = ((at.x - last.x) / seconds) * strength;
          let vy = ((at.y - last.y) / seconds) * strength;
          const length = Math.hypot(vx, vy);
          if (length > limit * 0.02) {
            const soft = (limit * Math.tanh(length / limit)) / length;
            push(at.x, at.y, vx * soft, vy * soft, now);
          }
          last = { ...at, time: now };
        }
        let alive = false;
        swirls.forEach((s, i) => {
          const age = now - s.born;
          const on = age < LIFE;
          alive = alive || on;
          const rest = on ? 1 - age / LIFE : 0;
          const push = on ? (1 - Math.exp(-age / 0.22)) * rest * rest * (3 - 2 * rest) : 0;
          const drift = on ? 1 - Math.exp(-age * 1.4) : 0;
          data.set([s.x + s.vx * drift, s.y + s.vy * drift, s.vx * push, s.vy * push], i * 4);
          sizes[i] = size + (on ? spread * drift : 0);
        });
        return alive;
      },
      data,
      sizes,
    };
  }

  // Compiles a full-canvas shader. Returns null when WebGL is unavailable.
  function createShader(canvas, options, fragment, names) {
    const gl = canvas.getContext("webgl", { antialias: false, depth: false, ...options });
    if (!gl) return null;
    const program = gl.createProgram();
    const vertex = "attribute vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }";
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    // One triangle, larger than the canvas.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {};
    for (const name of [...names, "wake", "wakeSize"]) uniforms[name] = gl.getUniformLocation(program, name);
    return { gl, uniforms };
  }

  return { GLSL, createWake, createShader };
})();
