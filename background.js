/* Slow, folding light behind the page. Plain WebGL, no dependencies.
   Without WebGL the page simply stays black. */
(() => {
  const SPEED = 1;        // 1 = default pace
  const BRIGHTNESS = 0.71; // even the brightest colour keeps white text at 4.5:1
  const GRAIN = 0.055;
  const START = 188;      // seconds into the motion at page load
  const FOLLOW = 1;       // how far the light turns with the cursor, 0 = not at all
  const LAG = 0.5;        // seconds; higher settles more slowly
  const FRAME = 1000 / 30; // resting frame rate; full rate while following the cursor

  const VERTEX = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `;

  const FRAGMENT = `
    precision highp float;
    uniform vec2 size;
    uniform float time;
    uniform float brightness;
    uniform float grain;
    uniform vec2 pointer; // eased, -1 to 1 from the centre

    float hash(vec3 p) {
      p = fract(p * vec3(0.1031, 0.1030, 0.0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    // Smooth value noise, -1 to 1.
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec2 e = vec2(0.0, 1.0);
      return 2.0 * mix(
        mix(mix(hash(i + e.xxx), hash(i + e.yxx), f.x),
            mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y),
        mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x),
            mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z) - 1.0;
    }

    vec3 blend(vec3 a, vec3 b, float from, float to, float x) {
      return mix(a, b, smoothstep(from, to, x));
    }

    // A cut through the light: black, ember, a bright ribbon, its shadow,
    // then a long fall through clay and taupe back to black.
    vec3 light(float x, float heat) {
      vec3 c = vec3(0.012, 0.008, 0.008);
      c = blend(c, vec3(0.42, 0.02, 0.015), 0.02, 0.17, x);
      c = blend(c, mix(vec3(0.62, 0.06, 0.02), vec3(1.00, 0.46, 0.17), heat), 0.14, 0.25, x);
      c = blend(c, vec3(0.24, 0.045, 0.03), 0.25, 0.33, x);
      c = blend(c, vec3(0.74, 0.36, 0.24), 0.32, 0.52, x);
      c = blend(c, vec3(0.53, 0.43, 0.345), 0.48, 0.68, x);
      c = blend(c, vec3(0.20, 0.20, 0.20), 0.64, 0.82, x);
      c = blend(c, vec3(0.012, 0.008, 0.008), 0.78, 0.98, x);
      return c;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / size;
      vec2 p = (gl_FragCoord.xy - 0.5 * size) / sqrt(size.x * size.y);

      // The cursor turns the whole field and carries the folds onward.
      float a = pointer.x * 0.75;
      p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
      float shift = pointer.x * 0.30 + pointer.y * 0.45;

      // Two layers of slow displacement make the folds.
      vec2 q = p + 0.34 * vec2(
        noise(vec3(p * 1.15 + 3.7, time * 0.050 + shift)),
        noise(vec3(p * 1.15 + 9.2, time * 0.043 + shift)));
      float fold = noise(vec3(q * vec2(1.7, 0.9) + 21.4, time * 0.036 + shift * 0.6));

      float x = fract(0.36 + q.y * 0.52 - q.x * 0.10 + fold * 0.36 + time * 0.006 - pointer.y * 0.07);
      float heat = smoothstep(-0.45, 0.45, noise(vec3(p * 0.9 + 40.0, time * 0.03)) - p.x * 0.5);

      vec3 c = light(x, heat) * brightness;
      c *= mix(0.62, 1.0, smoothstep(0.0, 0.30, uv.y)); // quieter behind the footer

      float g = hash(vec3(gl_FragCoord.xy, 7.0)) - 0.5;
      c += g * grain * (0.35 + 1.3 * max(c.r, c.b));

      gl_FragColor = vec4(c, 1.0);
    }
  `;

  const canvas = document.querySelector(".background");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const target = [0, 0], eased = [0, 0], pointer = [0, 0];
  let gl, uniforms, frame = 0, last = -Infinity;

  function setup() {
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return false;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);

    // One triangle, larger than the screen.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    uniforms = {};
    for (const name of ["size", "time", "brightness", "grain", "pointer"]) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    gl.uniform1f(uniforms.brightness, BRIGHTNESS);
    gl.uniform1f(uniforms.grain, GRAIN);
    return true;
  }

  function draw(now) {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    const width = Math.round(canvas.clientWidth * scale);
    const height = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform2f(uniforms.size, width, height);
    gl.uniform1f(uniforms.time, START + (now / 1000) * SPEED);
    gl.uniform2f(uniforms.pointer, pointer[0] * FOLLOW, pointer[1] * FOLLOW);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Eased twice, so the light gathers speed as gently as it settles.
  function follow(seconds) {
    const k = 1 - Math.exp(-seconds / LAG);
    for (const i of [0, 1]) {
      eased[i] += (target[i] - eased[i]) * k;
      pointer[i] += (eased[i] - pointer[i]) * k;
    }
  }

  function loop(now) {
    const following = Math.hypot(target[0] - pointer[0], target[1] - pointer[1]) > 0.002;
    if (following || now - last >= FRAME - 2) {
      follow(Math.min((now - last) / 1000, 0.1));
      last = now;
      draw(now);
    }
    frame = requestAnimationFrame(loop);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (still.matches) {
      pointer.fill(0);
      draw(0);
    } else frame = requestAnimationFrame(loop);
  }

  if (!setup()) return;
  run();
  canvas.classList.add("is-lit");

  addEventListener("pointermove", (event) => {
    target[0] = (event.clientX / innerWidth) * 2 - 1;
    target[1] = 1 - (event.clientY / innerHeight) * 2;
  }, { passive: true });

  still.addEventListener("change", run);
  addEventListener("resize", () => { if (still.matches) draw(0); });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
  });
  canvas.addEventListener("webglcontextrestored", () => { if (setup()) run(); });
})();
