const handoff = document.querySelector('#handoff');
const copyButton = document.querySelector('#copy-windows');
const feedback = document.querySelector('#copy-status');
const manualCopy = document.querySelector('#copy-fallback');
const manualLink = document.querySelector('#windows-link');

handoff.hidden = false;

copyButton.addEventListener('click', async () => {
  const link = new URL('./#windows', window.location.href).href;
  feedback.textContent = '';

  try {
    await navigator.clipboard.writeText(link);
    manualCopy.hidden = true;
    feedback.textContent = 'Link Windows disalin.';
  } catch {
    manualLink.value = link;
    manualCopy.hidden = false;
    manualLink.focus();
    manualLink.select();
    feedback.textContent = 'Salin link Windows dari kolom di bawah.';
  }
});
