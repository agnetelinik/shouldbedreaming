/* Sends the news sign-up through Web3Forms without leaving the page. */
(() => {
  const form = document.querySelector(".news");
  const field = form.elements.email;
  const status = form.querySelector(".news-status");
  const text = document.documentElement.lang === "lt" ? {
    check: "Patikrinkite adresą.",
    thanks: "Ačiū. Susisieksime.",
    failed: "Kažkas nepavyko. Bandykite dar kartą.",
  } : {
    check: "Please check the address.",
    thanks: "Thank you. We’ll be in touch.",
    failed: "Something went wrong. Please try again.",
  };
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
      say(text.check, "error");
      field.focus();
      return;
    }

    sending = true;
    say("", "sending");
    form.elements.subject.value = `New subscriber: ${field.value.trim()}`;
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(12000),
      });
      const { success } = await response.json();
      if (!response.ok || !success) throw new Error("Not accepted");
      say(text.thanks, "done");
      form.reset();
      field.blur();
      document.dispatchEvent(new CustomEvent("subscribed", { detail: form }));
    } catch {
      say(text.failed, "error");
    }
    sending = false;
  });
})();
