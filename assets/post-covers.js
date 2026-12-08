'use strict';

document.querySelectorAll('img[data-fallback-cover]').forEach((image) => {
  function showFallback() {
    const fallback = image.dataset.fallbackCover;
    if (!fallback) return;

    delete image.dataset.fallbackCover;
    image.alt = '';
    image.classList.add('post-cover-placeholder');
    image.src = fallback;
  }

  image.addEventListener('error', showFallback, { once: true });
  if (image.complete && image.naturalWidth === 0) showFallback();
});
