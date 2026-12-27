/* Receives the news sign-up at /subscribe and keeps the address in Workers KV.
   Every other request is a static file. */
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/subscribe") return env.ASSETS.fetch(request);

    const wantsJson = (request.headers.get("accept") || "").includes("application/json");
    const reply = (status, message) => wantsJson
      ? Response.json({ message }, { status })
      : new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

    if (request.method !== "POST") return Response.redirect(url.origin, 303);
    if (request.headers.get("origin") !== url.origin) return reply(403, "Please sign up from the website.");

    const visitor = request.headers.get("cf-connecting-ip") || "unknown";
    const { success } = await env.LIMIT.limit({ key: visitor });
    if (!success) return reply(429, "Please try again in a minute.");

    let form;
    try {
      form = await request.formData();
    } catch {
      return reply(400, "Please try again.");
    }

    const thanks = "Thank you. We’ll be in touch.";
    if (form.get("website")) return reply(200, thanks); // only bots fill this in

    const email = String(form.get("email") || "").trim().toLowerCase();
    if (email.length > 254 || !EMAIL.test(email)) return reply(400, "Please check the address.");

    try {
      // The address is the key, so signing up twice changes nothing.
      const known = await env.NEWS.getWithMetadata(email);
      if (known.value === null) {
        await env.NEWS.put(email, "news", { metadata: { joined: new Date().toISOString() } });
      }
    } catch (error) {
      console.error("Sign-up could not be saved", error.message);
      return reply(503, "Something went wrong. Please try again.");
    }
    return reply(200, thanks);
  },
};
