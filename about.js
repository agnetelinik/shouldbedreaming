/* Opens the studio overlay. Without JavaScript the link goes to /studio. */
(() => {
  const link = document.querySelector(".more");
  const about = document.querySelector(".about");
  if (!about.showModal) return;

  link.setAttribute("role", "button");
  link.setAttribute("aria-haspopup", "dialog");

  function open(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    about.showModal();
    about.querySelector(".about-page").scrollTop = 0;
  }

  // Fades out before it closes.
  async function close() {
    if (about.classList.contains("is-closing")) return;
    about.classList.add("is-closing");
    await Promise.allSettled(about.getAnimations().map((animation) => animation.finished));
    about.classList.remove("is-closing");
    about.close();
  }

  // The language links arrive with the overlay already open.
  if (location.hash === "#about") {
    history.replaceState(null, "", location.pathname);
    about.showModal();
  }

  link.addEventListener("click", open);
  link.addEventListener("keydown", (event) => { if (event.key === " ") open(event); });
  about.querySelector(".about-close").addEventListener("click", close);
  about.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
})();
