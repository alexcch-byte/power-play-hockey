/* The home screen's photo-real player in the favourite club's colours: a copy of the app's ui/CoverArt.kt, whose numbers
   must match. cover_base.jpg is everything but the kit; cover_tint.jpg says how brightly each kit colour is lit
   (red = jersey, green = trim and gloves, blue = helmet). */
window.Cover = (function () {
  'use strict';
  var TINT_MAX = 1.5, TINT_FLOOR = 6, BADGE_X = 1062, BADGE_Y = 584, BADGE_R = 112, CHEST_LIGHT = 0.62;
  var HALF = Math.floor(BADGE_R * 13 / 10);
  var photos = null;

  function load(done) {
    if (photos) return done(photos);
    var got = [], left = 2;
    ['cover_base.jpg', 'cover_tint.jpg'].forEach(function (src, n) {
      var im = new Image();
      im.onload = function () { got[n] = im; if (!--left) done(photos = got); };
      im.src = src; // if it can't be loaded the home screen just stays dark
    });
  }

  function sheet(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function pixels(im) {
    var g = sheet(im.naturalWidth, im.naturalHeight).getContext('2d');
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, im.naturalWidth, im.naturalHeight);
  }

  /** Paints the finished photo into canvas [el]. */
  function draw(el, club) {
    load(function (im) {
      var H = window.Hockey, kit = H.kit(club), out = pixels(im[0]), w = out.width, h = out.height;
      var o = out.data, t = pixels(im[1]).data, size = HALF * 2, patch = sheet(size, size);
      H.badge(patch, club, BADGE_R);
      var b = patch.getContext('2d').getImageData(0, 0, size, size).data;
      var light = [], crestLight = [], v, i;
      for (v = 0; v < 256; v++) {
        light[v] = Math.max(v - TINT_FLOOR, 0) / (255 - TINT_FLOOR) * TINT_MAX;
        // The crest catches the light and folds of the cloth under it, a little softened
        crestLight[v] = Math.pow(Math.min(Math.max(light[v] / CHEST_LIGHT, 0.12), 1.5), 0.75) * 0.88;
      }
      function tables(c) {
        return [c >> 16 & 255, c >> 8 & 255, c & 255].map(function (ch) {
          var a = new Float32Array(256);
          for (var n = 0; n < 256; n++) a[n] = light[n] * ch;
          return a;
        });
      }
      var jersey = tables(kit.primary), trim = tables(kit.secondary), helmet = tables(kit.helmet);
      var left = BADGE_X - HALF, top = BADGE_Y - HALF, p = 0;
      for (var y = 0; y < h; y++) {
        var onBadge = y >= top && y < top + size;
        for (var x = 0; x < w; x++, p += 4) {
          var j = t[p], s = t[p + 1], k = t[p + 2];
          if (j <= TINT_FLOOR && s <= TINT_FLOOR && k <= TINT_FLOOR) continue;
          var q = onBadge && x >= left && x < left + size ? ((y - top) * size + x - left) * 4 : -1;
          var a = q < 0 ? 0 : b[q + 3] / 255;
          for (i = 0; i < 3; i++) {
            v = jersey[i][j];
            if (a) v = v * (1 - a) + b[q + i] * crestLight[j] * a;
            o[p + i] = o[p + i] + v + trim[i][s] + helmet[i][k]; // the array clamps to 255
          }
        }
      }
      el.width = w; el.height = h;
      el.getContext('2d').putImageData(out, 0, 0);
      el.className = 'on';
    });
  }

  return { draw: draw };
})();
