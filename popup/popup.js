import { generatePlaywrightSpec, generateZodFile, parseInputToRequests } from '../lib/generators.js';

const inputArea = document.getElementById('inputArea');
const outputArea = document.getElementById('outputArea');
const genPlaywrightBtn = document.getElementById('genPlaywrightBtn');
const genZodBtn = document.getElementById('genZodBtn');
const copyOutBtn = document.getElementById('copyOutBtn');

function render(mode) {
  const requests = parseInputToRequests(inputArea.value);
  if (requests.length === 0) {
    outputArea.textContent = '// Invalid or empty JSON / HAR input.';
    return;
  }
  outputArea.textContent =
    mode === 'zod' ? generateZodFile(requests) : generatePlaywrightSpec(requests);
}

genPlaywrightBtn.addEventListener('click', () => render('playwright'));
genZodBtn.addEventListener('click', () => render('zod'));

copyOutBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(outputArea.textContent || '');
    copyOutBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyOutBtn.textContent = 'Copy';
    }, 1000);
  } catch (err) {
    console.error('Copy failed:', err);
  }
});
