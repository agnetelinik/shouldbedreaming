/* The Close link on the privacy and copyright pages returns to where the
   visitor was. Without JavaScript, or when they arrived from elsewhere, it goes home. */
document.querySelector(".page-close").addEventListener("click", (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || history.length < 2) return;
  if (!document.referrer || new URL(document.referrer).origin !== location.origin) return;
  event.preventDefault();
  history.back();
});
