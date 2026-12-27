/* Sends the news sign-up without leaving the page. Without JavaScript the form
   still submits normally. */
(() => {
  const form = document.querySelector(".news");
  const field = form.elements.email;
  const status = form.querySelector(".news-status");
  let sending = false;

  function say(message, state) {
    status.textContent = message;
    form.dataset.state = state;
    field.setAttribute("aria-invalid", state === "error");
  }

  form.noValidate = true;
  field.addEventListener("input", () => { if (form.dataset.state === "error") say("", ""); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    if (!field.value.trim() || !field.validity.valid) {
      say("Please check the address.", "error");
      field.focus();
      return;
    }

    sending = true;
    say("", "sending");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(12000),
      });
      const { message } = await response.json();
      say(message, response.ok ? "done" : "error");
      if (response.ok) {
        form.reset();
        field.blur();
      }
    } catch {
      say("Something went wrong. Please try again.", "error");
    }
    sending = false;
  });
})();
