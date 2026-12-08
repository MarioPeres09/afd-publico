'use strict';

const trigger = document.getElementById('post-video');
trigger.addEventListener('click', () => {
  const id = trigger.dataset.video;
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;

  const player = document.createElement('iframe');
  player.className = 'post-video';
  player.title = 'Vídeo do YouTube da publicação';
  player.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1';
  player.allow = 'autoplay; fullscreen; picture-in-picture';
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  player.allowFullscreen = true;
  trigger.replaceWith(player);
  player.focus();
});
