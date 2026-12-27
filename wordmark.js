/* Turns the name to liquid under the cursor. The real text stays in the page
   and is what you see at rest; the canvas only takes over while it moves. */
(async () => {
  const LIQUID = 1;   // strength, 0 = none
  const PAD = 0.7;    // room around the letters, in em
  const REACH = 0.3;  // how close the cursor has to be, in em

  // A finger is wider than a cursor, hides what it touches and lifts quickly, so
  // on touch the name reacts from further away, more strongly and for longer.
  const TOUCH_REACH = 1.2;
  const TOUCH_BOOST = 1.6;
  const TOUCH_LINGER = 1100; // milliseconds

  const FRAGMENT = `
    precision highp float;
    uniform vec2 size;    // canvas, in em
    uniform vec2 cursor;  // em, from the bottom left
    uniform float pixel;  // one device pixel, in em
    uniform float time;
    uniform float amount; // 0 = still, 1 = liquid
    uniform vec3 color;
    uniform sampler2D letters;
    ${Fluid.GLSL}

    float ink(vec2 p) { return texture2D(letters, p / size).a; }

    void main() {
      vec2 p = gl_FragCoord.xy * pixel;
      vec2 d = p - cursor;
      float near = amount * exp(-dot(d, d) / 4.5);

      // The cursor's wake, plus a slow swell around it.
      p -= flow(p);
      p += near * 0.075 * vec2(
        sin(p.y * 1.9 + p.x * 0.8 + time * 1.3),
        sin(p.x * 2.1 - time * 1.5) + 0.35 * sin(p.x * 3.7 + time * 1.1));

      // Averaging then re-sharpening rounds corners and lets close letters
      // run together, the way surface tension would.
      float radius = 0.034 * near;
      float soft = 0.0;
      for (int i = 0; i < 28; i++) {
        float k = float(i) + 0.5, turn = k * 2.399963;
        soft += ink(p + radius * sqrt(k / 28.0) * vec2(cos(turn), sin(turn)));
      }
      soft /= 28.0;
      float edge = clamp(pixel / max(radius * 2.4, pixel), 0.06, 1.0) * 0.5;
      float mask = mix(ink(p), smoothstep(0.5 - edge, 0.5 + edge, soft), smoothstep(pixel, pixel * 3.0, radius));
      gl_FragColor = vec4(color * mask, mask);
    }
  `;

  const name = document.querySelector(".wordmark");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");

  // Let the name finish arriving before it can be disturbed.
  await document.fonts.ready;
  await Promise.allSettled(name.getAnimations({ subtree: true }).map((animation) => animation.finished));

  const names = ["size", "cursor", "pixel", "time", "amount", "color", "letters"];
  let shader = Fluid.createShader(canvas, { alpha: true }, FRAGMENT, names);
  if (!shader) return;
  name.append(canvas);

  const wake = Fluid.createWake({ size: 0.75, spread: 0.45, strength: LIQUID * 0.045, limit: LIQUID * 0.26 });
  const cursor = [0, 0], eased = [0, 0];
  let box, em, boost = 1, over = false, amount = 0, running = false, last = 0, lifting;

  // Draws the letters exactly where the browser set them.
  function measure() {
    const { gl, uniforms } = shader;
    const style = getComputedStyle(name);
    const scale = Math.min(devicePixelRatio || 1, 3);
    em = parseFloat(style.fontSize);
    box = name.getBoundingClientRect();
    const pad = Math.round(em * PAD);
    const width = Math.ceil(box.width) + pad * 2, height = Math.ceil(box.height) + pad * 2;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.cssText = `left:${-pad}px;top:${-pad}px;width:${width}px;height:${height}px`;

    const sheet = document.createElement("canvas");
    sheet.width = canvas.width;
    sheet.height = canvas.height;
    const pen = sheet.getContext("2d");
    pen.scale(canvas.width / width, canvas.height / height);
    pen.font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
    const ascent = pen.measureText("H").fontBoundingBoxAscent;
    const range = document.createRange();
    for (const span of name.querySelectorAll("span")) {
      const text = span.firstChild;
      for (let i = 0; i < text.length; i++) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const place = range.getBoundingClientRect();
        pen.fillText(text.data[i], place.left - box.left + pad, place.top - box.top + pad + ascent);
      }
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, key, value);

    const pixel = width / canvas.width / em;
    gl.uniform1f(uniforms.pixel, pixel);
    gl.uniform2f(uniforms.size, canvas.width * pixel, canvas.height * pixel);
    gl.uniform3fv(uniforms.color, getComputedStyle(document.body).color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255));
  }

  function loop(time) {
    const now = time / 1000;
    const seconds = Math.min(Math.max(now - last, 0), 0.1);
    last = now;
    amount += ((over ? 1 : 0) - amount) * (1 - Math.exp(-seconds / (over ? 0.35 : 0.5)));
    for (const i of [0, 1]) eased[i] += (cursor[i] - eased[i]) * (1 - Math.exp(-seconds / 0.12));
    const moving = wake.update(now);

    if (!over && !moving && amount < 0.004) {
      running = false;
      amount = 0;
      name.classList.remove("is-liquid");
      return;
    }

    const { gl, uniforms } = shader;
    gl.uniform1f(uniforms.time, now % 1000);
    gl.uniform1f(uniforms.amount, amount * LIQUID * boost);
    gl.uniform2fv(uniforms.cursor, eased);
    gl.uniform4fv(uniforms.wake, wake.data);
    gl.uniform1fv(uniforms.wakeSize, wake.sizes);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    name.classList.add("is-liquid");
    requestAnimationFrame(loop);
  }

  function leave() {
    clearTimeout(lifting);
    lifting = 0;
    over = false;
    wake.leave();
  }

  // Stirs the name at a point. Returns false when the point is too far away.
  function stir({ clientX, clientY }, distance) {
    const area = name.getBoundingClientRect();
    const reach = distance * parseFloat(getComputedStyle(name).fontSize);
    const inside = clientX > area.left - reach && clientX < area.right + reach
      && clientY > area.top - reach && clientY < area.bottom + reach;
    if (!inside || still.matches || shader.gl.isContextLost()) return false;

    clearTimeout(lifting);
    lifting = 0;
    if (!running) measure();
    const x = (clientX - area.left) / em + PAD;
    const y = (area.bottom - clientY) / em + PAD;
    cursor[0] = x;
    cursor[1] = y;
    wake.move(x, y);
    over = true;
    if (!running) {
      eased[0] = x;
      eased[1] = y;
      running = true;
      last = performance.now() / 1000;
      requestAnimationFrame(loop);
    }
    return true;
  }

  function hover(event) {
    if (event.pointerType === "touch") return;
    boost = 1;
    if (!stir(event, REACH) && over) leave();
  }

  function linger() {
    clearTimeout(lifting);
    if (over) lifting = setTimeout(leave, TOUCH_LINGER);
  }

  addEventListener("pointermove", hover, { passive: true });
  addEventListener("pointerdown", hover, { passive: true });
  document.documentElement.addEventListener("pointerleave", (event) => { if (event.pointerType !== "touch") leave(); });

  // Touch events, as in background.js: a swipe never cuts them short.
  addEventListener("touchstart", (event) => {
    if (document.querySelector("dialog[open]")) return;
    boost = TOUCH_BOOST;
    wake.leave();
    if (stir(event.changedTouches[0], TOUCH_REACH)) wake.tap(...cursor, performance.now() / 1000);
  }, { passive: true });
  addEventListener("touchmove", (event) => {
    if (document.querySelector("dialog[open]")) return;
    if (!stir(event.touches[0], TOUCH_REACH) && !lifting) linger();
  }, { passive: true });
  for (const type of ["touchend", "touchcancel"]) addEventListener(type, linger, { passive: true });

  addEventListener("resize", () => { if (running) measure(); });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    leave();
    name.classList.remove("is-liquid");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    shader = Fluid.createShader(canvas, { alpha: true }, FRAGMENT, names) || shader;
  });
})();
