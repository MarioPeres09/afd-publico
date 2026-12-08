'use strict';

document.getElementById('video-theme')?.addEventListener('change', (event) => {
  const lesson = event.currentTarget.value;
  document.querySelectorAll('#video-library .post-card').forEach((card) => {
    card.hidden = lesson !== '' && card.dataset.videoLesson !== lesson;
  });
});
