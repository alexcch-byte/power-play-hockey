// Saves the whole game on the tablet so it opens fast and works offline. tools/build_web.py fills in the two values.
const CACHE = 'pph-0e7bd9c7bc';
const FILES = ["./", "app.js", "audio/anthem_ocanada.mp3", "audio/body_hit.wav", "audio/body_hit_2.wav", "audio/body_hit_3.wav", "audio/boo.wav", "audio/button_click.wav", "audio/cheer.wav", "audio/crowd_loop.wav", "audio/crowd_roar.wav", "audio/deke.wav", "audio/faceoff.wav", "audio/fire.wav", "audio/gasp.wav", "audio/glass.wav", "audio/goal.wav", "audio/horn.wav", "audio/jingle_goal.mp3", "audio/jingle_lose.mp3", "audio/jingle_period.mp3", "audio/jingle_win.mp3", "audio/music_clutch.mp3", "audio/music_game.mp3", "audio/music_game_2.mp3", "audio/music_menu.mp3", "audio/one_timer.wav", "audio/organ_rally.wav", "audio/pad_stack.wav", "audio/pass.wav", "audio/pass_2.wav", "audio/pass_3.wav", "audio/penalty.wav", "audio/pickup.wav", "audio/pickup_2.wav", "audio/pickup_3.wav", "audio/post.wav", "audio/puck_hit.wav", "audio/puck_hit_2.wav", "audio/puck_hit_3.wav", "audio/save.wav", "audio/save_2.wav", "audio/save_3.wav", "audio/skate1.wav", "audio/skate2.wav", "audio/skate3.wav", "audio/skate4.wav", "audio/tail_bright.wav", "audio/tail_dark.wav", "audio/ui_toggle.wav", "audio/wall_bounce.wav", "audio/wall_bounce_2.wav", "audio/wall_bounce_3.wav", "audio/whistle.wav", "audio/whistle_short.wav", "audio/wind_loop.wav", "cover.js", "cover_base.jpg", "cover_tint.jpg", "game.js", "icon-180.png", "icon-192.png", "icon-512.png", "manifest.webmanifest", "style.css"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pph-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
