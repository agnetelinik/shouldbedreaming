/*! Strawberry symbol © SHOULDBEDREAMING. All rights reserved. See https://shouldbedreaming.com/copyright */
/* Moving the mouse sheds small strawberries, which drift, turn and fade.
   Subscribing to news sends up a burst of them. */
(() => {
  const SIZE = 26;      // px
  const INTERVAL = 80;  // ms between strawberries, at most
  const SPACING = 30;   // px between strawberries, at least

  const ICON = `
    <svg viewBox="0 0 24 24" width="${SIZE}" height="${SIZE}" fill="currentColor">
      <path d="M12 6.6C11.3 4.9 9.3 3.7 6.6 4.1c.5 1 1.1 1.7 1.9 2.2-1.3.1-2.4.6-3.2 1.5 2.5 1.2 5 .9 6.7-.4 1.7 1.3 4.2 1.6 6.7.4-.8-.9-1.9-1.4-3.2-1.5.8-.5 1.4-1.2 1.9-2.2-2.7-.4-4.7.8-5.4 2.5z"/>
      <path d="M12.5 5.2c-.1-1.5.3-2.7 1.3-3.7l-1.1-.6c-1.1 1.2-1.5 2.7-1.3 4.3z"/>
      <path fill-rule="evenodd" d="M4.5 9C3.6 10.3 3.5 12 4.1 14c1.2 4 4.9 8.6 7.9 8.6s6.7-4.6 7.9-8.6c.6-2 .5-3.7-.4-5-2.7 1.1-5.3.9-7.5-.4C9.8 9.9 7.2 10.1 4.5 9z
        M8 12.1a.6.85 0 1 0 0 1.7.6.85 0 1 0 0-1.7z M12 11.5a.6.85 0 1 0 0 1.7.6.85 0 1 0 0-1.7z M16 12.1a.6.85 0 1 0 0 1.7.6.85 0 1 0 0-1.7z
        M10 15.1a.6.85 0 1 0 0 1.7.6.85 0 1 0 0-1.7z M14 15.1a.6.85 0 1 0 0 1.7.6.85 0 1 0 0-1.7z M12 18.3a.6.85 0 1 0 0 1.7.6.85 0 1 0 0-1.7z"/>
    </svg>`;

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const layer = document.createElement("div");
  layer.className = "strawberries";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);

  const between = (low, high) => low + Math.random() * (high - low);
  let last = null;

  function shed(x, y) {
    if (layer.parentNode !== document.body) document.body.append(layer);
    const berry = document.createElement("div");
    berry.innerHTML = ICON;
    layer.append(berry);

    const left = x - SIZE / 2, top = y - SIZE / 2;
    const drift = between(-34, 34), fall = between(18, 34), turn = between(-24, 24);
    const pose = (part, scale, opacity) => ({
      transform: `translate(${left + drift * part}px, ${top + fall * part}px) rotate(${turn * (1 - part)}deg) scale(${scale})`,
      opacity,
      offset: part,
    });
    berry.animate([pose(0, 0.5, 0), pose(0.08, 1, 1), pose(1, 0.1, 0)], { duration: between(850, 1700) })
      .onfinish = () => berry.remove();
  }

  // One strawberry thrown from a point: up and out, then falling as it fades.
  function toss(x, y, delay) {
    const berry = document.createElement("div");
    berry.innerHTML = ICON;
    layer.append(berry);

    const angle = between(-0.85, 0.85), speed = between(260, 520);
    const vx = Math.sin(angle) * speed, vy = -Math.cos(angle) * speed;
    const seconds = between(1.5, 2.3), turn = between(-220, 220), scale = between(0.45, 1);
    const frames = Array.from({ length: 25 }, (_, i) => {
      const part = i / 24, t = part * seconds;
      const slowed = (1 - Math.exp(-1.6 * t)) / 1.6; // air resistance
      return {
        transform: `translate(${x - SIZE / 2 + vx * slowed}px, ${y - SIZE / 2 + vy * slowed + 130 * t * t}px) rotate(${turn * slowed}deg) scale(${scale * Math.min(1, 0.3 + part * 7)})`,
        opacity: part < 0.55 ? 1 : (1 - part) / 0.45,
      };
    });
    berry.animate(frames, { duration: seconds * 1000, delay, fill: "backwards" }).onfinish = () => berry.remove();
  }

  document.addEventListener("subscribed", ({ detail: form }) => {
    if (still.matches) return;
    (form.closest("dialog") || document.body).append(layer); // above the overlay
    // A moment for the phone's keyboard to close.
    setTimeout(() => {
      const box = form.getBoundingClientRect();
      for (let i = 0; i < 22; i++) toss(box.left + box.width / 2 + between(-50, 50), box.top + box.height / 2, between(0, 260));
    }, 250);
  });

  addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || still.matches || document.querySelector("dialog[open]")) return;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (last && (time - last.time < INTERVAL || Math.hypot(x - last.x, y - last.y) < SPACING)) return;
    if (last) shed(x, y);
    last = { x, y, time };
  }, { passive: true });
})();
