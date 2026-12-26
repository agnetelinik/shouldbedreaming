/* Slow, folding light behind the page. Plain WebGL, no dependencies.
   Without WebGL the page simply stays black. */
(() => {
  const SPEED = 1;        // 1 = default pace
  const BRIGHTNESS = 0.74; // kept low enough for white text to stay legible
  const GRAIN = 0.055;
  const START = 188;      // seconds into the motion at page load
  const FRAME = 1000 / 30;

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

      // Two layers of slow displacement make the folds.
      vec2 q = p + 0.34 * vec2(
        noise(vec3(p * 1.15 + 3.7, time * 0.050)),
        noise(vec3(p * 1.15 + 9.2, time * 0.043)));
      float fold = noise(vec3(q * vec2(1.7, 0.9) + 21.4, time * 0.036));

      float x = fract(0.36 + q.y * 0.52 - q.x * 0.10 + fold * 0.36 + time * 0.006);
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
    for (const name of ["size", "time", "brightness", "grain"]) {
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
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    if (now - last >= FRAME - 2) {
      last = now;
      draw(now);
    }
    frame = requestAnimationFrame(loop);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (still.matches) draw(0);
    else frame = requestAnimationFrame(loop);
  }

  if (!setup()) return;
  run();
  canvas.classList.add("is-lit");

  still.addEventListener("change", run);
  addEventListener("resize", () => { if (still.matches) draw(0); });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
  });
  canvas.addEventListener("webglcontextrestored", () => { if (setup()) run(); });
})();
