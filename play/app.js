/* The page around the game: menus, dialogs and settings. The game itself is game.js (see tools/build_web.py), reached
   through the global `Hockey`. Plain JavaScript, kept to what older iPads and Fire tablets understand. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var ui = $('ui'), play = $('play'), rink = $('rink'), dialog = $('dialog'), turn = $('turn');
  var H = window.Hockey, S = window.STRINGS;
  if (!H && !window.STRINGS) return loadFailed();
  if (!H) { ui.innerHTML = '<p id="loading">This browser is too old to run the game. Try updating it.</p>'; return; }

  var apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var installed = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
  var touch = navigator.maxTouchPoints > 0;
  var screenName = 'menu', closers = [], playing = null;
  // Online games meet at relay-server/local.mjs: on this computer while testing, else through its Tailscale address.
  var SERVER = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'ws://127.0.0.1:8944' : 'wss://i7.tail7a235b.ts.net:10000';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function all(root, q) { return Array.prototype.slice.call(root.querySelectorAll(q)); }
  function density() { H.density(Math.min(window.devicePixelRatio || 1, 2)); }

  // ------------------------------------------------------------ sound: browsers wait for a tap or a key

  var preloaded = false;
  function unlock() {
    H.unlock();
    if (!preloaded) { preloaded = true; setTimeout(function () { H.preload(); if (!playing) H.menuMusic(); }, 0); }
  }
  ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach(function (e) { document.addEventListener(e, unlock, true); });
  document.addEventListener('visibilitychange', function () {
    H.hidden(document.hidden);
    if (document.hidden) { pauseGame(); hush(); } else if (playing) stayAwake();
  });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button')) H.click(); }, true);

  // Two fingers must never zoom or scroll the rink, whatever the browser thinks of touch-action.
  ['touchstart', 'touchmove'].forEach(function (e) { play.addEventListener(e, function (ev) { if (ev.cancelable) ev.preventDefault(); }, { passive: false }); });
  ['gesturestart', 'contextmenu', 'dblclick'].forEach(function (e) { document.addEventListener(e, function (ev) { if (ev.target.id !== 'code') ev.preventDefault(); }); });

  // ------------------------------------------------------------ screens

  function show(name, html) {
    closers.forEach(function (c) { c(); });
    closers = [];
    hush();
    density();
    screenName = name;
    if (name !== 'waiting') rest();
    ui.hidden = false;
    ui.className = name === 'menu' ? '' : 'inside';
    ui.innerHTML = html;
    ui.scrollTop = 0;
    checkTurn();
    if (name !== 'menu' && !(history.state && history.state.inside)) history.pushState({ inside: true }, '');
    return ui;
  }

  // The tablet's Back button: out of a screen to the menu, or pause a match.
  window.addEventListener('popstate', function () {
    if (playing) { history.pushState({ inside: true }, ''); pauseGame(); return; }
    if (screenName !== 'menu') menu();
  });

  function on(sel, fn) { all(ui, sel).forEach(function (b) { b.addEventListener('click', function () { fn(b); }); }); }
  function home() { if (history.state && history.state.inside) history.back(); else menu(); }

  function crest(canvas, team) { H.crest(canvas, team); }

  function choices(list, value, cls) {
    return '<div class="choices ' + (cls || '') + '">' + list.map(function (o) {
      return '<button data-v="' + esc(o[0]) + '" aria-pressed="' + (o[0] === value) + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }
  function bindChoices(el, fn) {
    var bs = all(el, '.choices button');
    bs.forEach(function (b) {
      b.addEventListener('click', function () { bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); fn(b.getAttribute('data-v')); });
    });
  }

  function sliders() {
    var s = H.settings();
    function one(k, label) {
      return '<label class="slider"><span>' + label + '</span><input type="range" min="0" max="100" step="5" value="' + s[k] + '" data-k="' + k + '"><output>' + volume(s[k]) + '</output></label>';
    }
    return one('sfx', S.audio_sfx) + one('music', S.audio_music);
  }
  function volume(v) { return +v ? v + '%' : S.audio_off; }
  function bindSliders(root) {
    all(root, '.slider input').forEach(function (i) {
      i.addEventListener('input', function () { H.set(i.getAttribute('data-k'), +i.value); i.nextSibling.textContent = volume(i.value); });
      if (i.getAttribute('data-k') === 'sfx') i.addEventListener('change', function () { H.click(); });
    });
  }

  // ------------------------------------------------------------ main menu

  function drawCover() { window.Cover.draw($('backdrop'), H.favourite()); }

  // The app's home icons (res/drawable/ic_home_*.xml).
  var ICONS = {
    tournament: 'M3 5h6v5h6M3 19h6v-5h6M15 12h6M15 10v4',
    online: 'M4.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M14.2 9a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0M1.5 20c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5M16.5 14.5c3.3 0 6 2 6 5.5',
    shootout: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5',
    school: 'M2.5 4h19v13h-19zM6 8l3 3M9 8l-3 3M12 12c2-4 4-3 6-4M8 21l2-4M16 21l-2-4',
    customise: 'M8 3L2 6.5l2 6 3-1.2V21h10v-9.7l3 1.2 2-6L16 3c-1 2-7 2-8 0zM7 17h10',
    help: 'M2.5 12a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0-19 0M9 9.5c0-4 6-4 6-.5 0 2.5-3 2.5-3 5M12 17.5v.5',
    sound: 'M3 9v6h4l5 4V5L7 9zM16 8.5c2 2 2 5 0 7M19 5.5c4 4 4 9 0 13',
    full: 'M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6',
    right: 'M9 4l8 8-8 8'
  };
  function icon(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[k] + '"/></svg>'; }

  function menu() {
    var fav = H.team(H.favourite());
    var full = canFull() && !apple && !installed;
    show('menu',
      '<div class="home"><div class="left"><h1 aria-label="Power Play Hockey"><span>POWER </span><span>PLAY</span><span>HOCKEY</span></h1>' +
      (apple && !installed ? '<p class="tip">For full screen: tap Share, then Add to Home Screen.</p>' : '') +
      '<button class="go" data-go="play"><span><b>Play Now</b><small>' + S.home_play_sub + '</small></span>' + icon('right') + '</button></div>' +
      '<div class="corner"><button class="club" data-go="customise"><canvas></canvas><span>' + (fav.city ? '<small>' + esc(fav.city) + '</small>' : '') + '<b>' + esc(fav.nick) + '</b></span></button><div>' +
      '<button data-go="sound" aria-label="' + S.home_sound + '">' + icon('sound') + '</button>' +
      (full ? '<button data-go="full" aria-label="Full screen">' + icon('full') + '</button>' : '') + '</div></div><nav>' +
      [['tournament', S.home_tournament], ['online', 'Play a friend'], ['shootout', S.home_shootout], ['school', S.menu_school], ['customise', S.home_customise], ['help', S.home_how_to_play]]
        .map(function (b) { return '<button data-go="' + b[0] + '">' + icon(b[0]) + '<span>' + b[1] + '</span></button>'; }).join('') +
      '</nav></div>');
    crest(ui.querySelector('.club canvas'), fav.i);
    fitTitle();
    if (preloaded) H.menuMusic();
    on('[data-go]', function (b) {
      var go = b.getAttribute('data-go');
      if (go === 'full') toggleFull();
      else if (go === 'shootout') {
        var f = H.favourite();
        start({ mode: 'SHOOTOUT', home: f, away: H.shootoutRival(f), arena: H.settings().arena });
      } else ({ play: setup, online: online, tournament: tournament, school: school, customise: customise, help: help, sound: sound })[go]();
    });
  }

  // The title fills the space above Play Now. Tablets have different condensed fonts, so it is measured, not assumed.
  function fitTitle() {
    var h1 = ui.querySelector('.home h1');
    if (!h1) return;
    var left = h1.parentNode, room = left.clientHeight - 16;
    all(left, '.tip, .go').forEach(function (e) { room -= e.offsetHeight; });
    // held upright, the player's helmet starts a fifth of the way down
    if (window.innerHeight * 5 >= window.innerWidth * 6) room = Math.min(room, window.innerHeight * 0.19 - h1.getBoundingClientRect().top);
    h1.style.fontSize = '100px';
    var size = Math.min(100 * left.clientWidth / h1.offsetWidth, 100 * room / h1.offsetHeight);
    h1.style.fontSize = Math.max(24, Math.floor(size)) + 'px';
  }

  function sound() {
    box('<h2>' + S.home_sound + '</h2>' + sliders() + btn('done', S.home_done, 'yellow'));
    bindSliders(dialog);
    $('done').onclick = function () { dialog.hidden = true; };
  }

  function canFull() { var d = document.documentElement; return !!(d.requestFullscreen || d.webkitRequestFullscreen); }
  function isFull() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function goFull() {
    // On iPads a downward swipe leaves full screen, which every match is full of: Add to Home Screen does it there.
    if (apple || installed || !touch || !canFull() || isFull()) return;
    toggleFull();
  }
  function toggleFull() {
    var d = document.documentElement, p;
    try {
      if (isFull()) p = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else p = (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' });
      if (p && p.then) p.then(function () { if (isFull() && screen.orientation && screen.orientation.lock) return screen.orientation.lock('landscape'); }).catch(function () {});
    } catch (e) { /* not allowed here: play in the window */ }
  }

  // ------------------------------------------------------------ match setup

  var pick = { home: -1, away: -1, period: 120, difficulty: 'MEDIUM' };

  function teamPicker(id, label) {
    return '<div class="panel" id="' + id + '"><span class="label">' + label + '</span><div class="pick"><canvas></canvas><button aria-label="Previous team">‹</button><select aria-label="' + label + '"></select><button aria-label="Next team">›</button></div></div>';
  }

  function leaguePanel(value) {
    return '<div class="panel" id="league" style="margin-bottom:12px"><span class="label">' + S.settings_league + '</span>' + choices(H.leagues().map(function (l) { return [l, leagueName(l)]; }), value, 'wrap') + '</div>';
  }
  function periodChoices() { return choices([['60', S.period_1], ['120', S.period_2], ['180', S.period_3], ['300', S.period_5]], String(pick.period)); }

  function setup() {
    var s = H.settings();
    show('setup',
      '<div class="bar"><h2>' + S.settings_title + '</h2><button class="btn" id="back">Menu</button><button class="btn yellow" id="go">' + S.settings_start + '</button></div>' +
      leaguePanel(s.league) +
      '<div class="grid2">' + teamPicker('home', S.settings_your_team) + teamPicker('away', S.settings_opponent) +
      '<div class="panel" id="period"><span class="label">' + S.settings_period_length + '</span>' + periodChoices() + '</div>' +
      '<div class="panel" id="difficulty"><span class="label">' + S.settings_difficulty + '</span>' + choices([['EASY', S.difficulty_easy], ['MEDIUM', S.difficulty_medium], ['HARD', S.difficulty_hard]], pick.difficulty) + '</div>' +
      '<div class="panel" id="view"><span class="label">' + S.settings_view + '</span>' + choices([['LONG', S.view_long], ['SIDE', S.view_side]], s.view) + '</div>' +
      '<div class="panel" id="arena"><span class="label">' + S.settings_arena + '</span>' + choices([['INDOOR', S.arena_indoor], ['WINTER_POND', S.arena_winter_pond]], s.arena) + '</div>' +
      '<div class="panel">' + ['anthem', 'offsides'].map(function (k) { return '<label class="check"><input type="checkbox" data-k="' + k + '"' + (s[k] ? ' checked' : '') + '>' + S['settings_' + k] + '</label>'; }).join('') + '</div>' +
      '<div class="panel">' + sliders() + '</div></div>');
    bindSliders(ui);
    all(ui, '.check input').forEach(function (c) { c.addEventListener('change', function () { H.set(c.getAttribute('data-k'), c.checked); }); });
    var teams = [];

    function fill() {
      teams = H.teams(H.settings().league);
      var ids = teams.map(function (t) { return t.i; }), fav = H.favourite();
      if (ids.indexOf(pick.home) < 0) pick.home = ids.indexOf(fav) >= 0 ? fav : ids[0];
      if (ids.indexOf(pick.away) < 0 || pick.away === pick.home) pick.away = ids[(ids.indexOf(pick.home) + 1) % ids.length];
      ['home', 'away'].forEach(function (k) {
        $(k).querySelector('select').innerHTML = teams.map(function (t) { return '<option value="' + t.i + '">' + esc(t.name) + '</option>'; }).join('');
      });
      sync();
    }
    function sync() { ['home', 'away'].forEach(function (k) { $(k).querySelector('select').value = pick[k]; crest($(k).querySelector('canvas'), pick[k]); }); }
    // Choosing the other side's team swaps the two.
    function choose(k, i) { var o = k === 'home' ? 'away' : 'home'; if (i === pick[o]) pick[o] = pick[k]; pick[k] = i; sync(); }
    ['home', 'away'].forEach(function (k) {
      $(k).querySelector('select').addEventListener('change', function (e) { choose(k, +e.target.value); });
      all($(k), 'button').forEach(function (b, n) {
        b.addEventListener('click', function () {
          var ids = teams.map(function (t) { return t.i; });
          choose(k, ids[(ids.indexOf(pick[k]) + (n ? 1 : ids.length - 1)) % ids.length]);
        });
      });
    });
    bindChoices($('league'), function (v) { H.set('league', v); fill(); });
    bindChoices($('period'), function (v) { pick.period = +v; });
    bindChoices($('difficulty'), function (v) { pick.difficulty = v; });
    bindChoices($('view'), function (v) { H.set('view', v); });
    bindChoices($('arena'), function (v) { H.set('arena', v); });
    $('back').onclick = home;
    $('go').onclick = function () { start({ home: pick.home, away: pick.away, period: pick.period, difficulty: pick.difficulty, arena: H.settings().arena }); };
    fill();
  }

  function leagueName(l) {
    return { 'Timbits U7': S.league_timbits, 'GTHL': S.league_gthl, 'Parker Tobin U7 Memorial Jamboree': S.league_parker_tobin }[l] || l;
  }

  // ------------------------------------------------------------ playing a friend online

  var LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // none that look alike
  var WHY = {
    unreachable: 'Can\'t reach the game server right now. Check your internet, or try again later.',
    nocode: 'No game has that code. Check the letters with your friend.',
    taken: 'Two players are already in that game.',
    busy: 'The game server is busy. Try again in a minute.',
    idle: 'Nobody joined, so the game was closed.',
    old: 'One of you has an older version of the game. Both close it, open it again and retry.',
    left: 'Your friend left the game.',
    dropped: 'The connection was lost.'
  };

  function online(note, code) {
    var s = H.settings();
    show('online', '<div class="bar"><h2>Play a Friend</h2><button class="btn" id="back">Menu</button></div>' +
      (note ? '<p class="note" role="alert">' + esc(note) + '</p>' : '') +
      '<div class="grid2"><div class="panel"><span class="label">Join a friend\'s game</span><p>Type the code on your friend\'s screen.</p><div class="join">' +
      '<input id="code" maxlength="5" placeholder="CODE" aria-label="Game code" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false">' + btn('join', S.wifi_join, 'yellow') + '</div></div>' +
      '<div class="panel" id="period"><span class="label">Or host a game</span>' + periodChoices() + '<div class="join">' + btn('host', S.wifi_host, 'yellow') + '</div></div></div>' +
      '<div style="margin:12px 0">' + teamPicker('mine', S.settings_your_team) + '</div>' + leaguePanel(s.league));
    var ids = [], sel = $('mine').querySelector('select'), input = $('code');
    if (pick.mine === undefined) pick.mine = H.favourite();
    function set(i) { pick.mine = i; sel.value = i; crest($('mine').querySelector('canvas'), i); }
    function fill() {
      var teams = H.teams(H.settings().league);
      ids = teams.map(function (t) { return t.i; });
      sel.innerHTML = teams.map(function (t) { return '<option value="' + t.i + '">' + esc(t.name) + '</option>'; }).join('');
      set(ids.indexOf(pick.mine) >= 0 ? pick.mine : ids[0]);
    }
    sel.addEventListener('change', function () { set(+sel.value); });
    all($('mine'), 'button').forEach(function (b, n) { b.addEventListener('click', function () { set(ids[(ids.indexOf(pick.mine) + (n ? 1 : ids.length - 1)) % ids.length]); }); });
    bindChoices($('league'), function (v) { H.set('league', v); fill(); });
    bindChoices($('period'), function (v) { pick.period = +v; });
    function typed() { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('join').disabled = input.value.length !== 5; }
    input.addEventListener('input', typed);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !$('join').disabled) $('join').click(); });
    input.value = code || '';
    typed();
    $('join').onclick = function () { input.blur(); goFull(); connect(input.value); };
    $('host').onclick = function () { goFull(); connect(); };
    $('back').onclick = home;
    fill();
  }

  /** Joins the game with this code, or hosts a new one. */
  function connect(join, tries) {
    var code = join || '', started = false, i;
    if (!join) for (i = 0; i < 5; i++) code += LETTERS.charAt(Math.floor(Math.random() * LETTERS.length));
    show('waiting', '<div class="waiting"><p id="what">' + S.wifi_connecting_status + '</p><div id="mycode"></div><p id="hint"></p><div id="shareBox"></div>' + btn('cancel', S.wifi_cancel) + '</div>');
    $('cancel').onclick = function () { online('', join); };
    closers.push(function () { if (!started) H.disconnect(); });
    stayAwake(true);
    H.connect({
      url: SERVER + '/room/' + code + '?role=' + (join ? 'guest' : 'host'), host: !join, team: pick.mine, period: pick.period, arena: H.settings().arena,
      onOpen: function () {
        if (join) return;
        $('what').textContent = 'Your game code';
        $('mycode').textContent = code;
        $('hint').textContent = 'Your friend opens the game, taps Play a friend and types this code. The game starts when they join.';
        share(code);
      },
      onStart: function (o) { started = true; start(o); },
      onLost: function (why) {
        if (started) return lost(why);
        if (!join && why === 'taken' && !(tries > 3)) return connect(null, (tries || 0) + 1);   // that code was in use
        online(WHY[why] || WHY.dropped, join);
      }
    });
  }

  function share(code) {
    var url = location.origin + location.pathname + '?join=' + code;
    if (!navigator.share && !(navigator.clipboard && navigator.clipboard.writeText)) return;
    $('shareBox').innerHTML = btn('share', navigator.share ? 'Send a link' : 'Copy a link', 'yellow');
    $('share').onclick = function () {
      var b = this;
      if (navigator.share) navigator.share({ title: 'Power Play Hockey', text: 'Play hockey with me! Code: ' + code, url: url }).catch(function () {});
      else navigator.clipboard.writeText(url).then(function () { b.textContent = 'Link copied'; }).catch(function () {});
    };
  }

  function lost(why) {
    if (!playing) return;
    $('drop').hidden = true;
    var text = WHY[why] || WHY.dropped;
    // After the final whistle the result stays up.
    if (!dialog.hidden && $('next')) { $('next').textContent = text; if ($('again')) $('again').hidden = true; return; }
    H.match.pause();
    box('<h2>' + S.opponent_disconnected + '</h2><p>' + text + '</p>' + btn('quit', S.game_quit, 'yellow'));
    $('quit').onclick = function () { leave(); };
  }

  var peerPaused = false;
  function peerPause(on) {
    peerPaused = on;
    if (on) { if (dialog.hidden) peerBox(); return; }
    if ($('peer')) dialog.hidden = true;
    if (document.hidden || !turn.hidden) pauseGame();
  }
  function peerBox() {
    box('<h2>' + S.game_paused + '</h2><p id="peer">Your friend paused the game. It goes on when they come back.</p>' + btn('quit', S.game_quit, 'red'));
    $('quit').onclick = function () { leave(); };
  }

  // ------------------------------------------------------------ the match

  function start(o) {
    goFull();
    closers.forEach(function (c) { c(); });
    closers = [];
    hush();
    $('backdrop').style.visibility = 'hidden';
    ui.hidden = true;
    ui.innerHTML = '';
    screenName = 'match';
    if (!(history.state && history.state.inside)) history.pushState({ inside: true }, '');
    playing = o;
    play.hidden = false;
    $('drop').hidden = false;
    $('drop').firstChild.textContent = 'Getting the ice ready…';
    dialog.innerHTML = '';
    peerPaused = false;
    checkTurn();
    stayAwake();
    // Building the players and the rink takes a moment: let the message appear first.
    setTimeout(function () {
      if (playing !== o) return;
      o.canvas = rink;
      o.onPause = pauseGame;
      o.onOver = over;
      o.onBothReady = function () { $('drop').hidden = true; if (document.hidden || !turn.hidden) pauseGame(); };
      o.onReady = function () { if (o.net) $('drop').firstChild.textContent = 'Waiting for your friend…'; else o.onBothReady(); };
      o.onPeerPause = peerPause;
      o.onRematch = function () { dialog.hidden = true; };
      try { H.start(o); } catch (e) { console.error(e); leave(); }
    }, 60);
  }

  function leave(then) {
    H.match.close();
    H.disconnect();
    playing = null;
    dialog.hidden = true;
    play.hidden = true;
    rest();
    density();
    $('backdrop').style.visibility = '';
    (then || menu)();
    H.menuMusic();
  }

  function box(html) { dialog.innerHTML = '<div class="box" role="dialog" aria-modal="true">' + html + '</div>'; dialog.hidden = false; }
  function btn(id, label, cls) { return '<button class="btn ' + (cls || '') + '" id="' + id + '">' + label + '</button>'; }

  function pauseGame() {
    if (!playing || !dialog.hidden || !$('drop').hidden || H.match.isOver()) return;
    H.match.pause();
    var guest = playing.net && !playing.host;
    var pull = function () { return H.match.isPulled() ? 'Return goalie to crease' : 'Pull goalie (extra attacker)'; };
    var arena = function () { return 'Arena: ' + (H.match.arena() === 'WINTER_POND' ? S.arena_winter_pond : S.arena_indoor); };
    box('<h2>' + S.game_paused + '</h2>' + sliders() + btn('resume', S.game_resume, 'yellow') +
      (H.match.isShootout() || guest ? '' : btn('pull', pull(), 'small')) + btn('arenaBtn', arena(), 'small') +
      (canFull() && !apple && !installed ? btn('fullBtn', isFull() ? 'Leave full screen' : 'Full screen', 'small') : '') +
      '<div class="row">' + (playing.tournament || guest ? '' : btn('restart', S.game_restart)) + btn('quit', S.game_quit, 'red') + '</div>');
    bindSliders(dialog);
    $('resume').onclick = resume;
    if ($('pull')) $('pull').onclick = function () { H.match.togglePull(); this.textContent = pull(); };
    $('arenaBtn').onclick = function () { H.match.toggleArena(); this.textContent = arena(); };
    if ($('fullBtn')) $('fullBtn').onclick = function () { toggleFull(); resume(); };
    if ($('restart')) $('restart').onclick = function () { H.match.restart(); resume(); };
    $('quit').onclick = function () { leave(playing.tournament ? tournament : menu); };
  }
  function resume() { dialog.hidden = true; H.match.resume(); stayAwake(); checkTurn(); if (peerPaused && dialog.hidden) peerBox(); }

  function over(r) {
    var t = playing.tournament, guest = playing.net && !playing.host;
    box('<h2>' + (r.noScore ? 'Great game!' : r.won === true ? S.you_win : r.won === false ? S.you_lose : S.game_over) + '</h2><p>' +
      (r.noScore ? esc(r.homeName) + ' &amp; ' + esc(r.awayName) : esc(r.homeName) + '  ' + r.home + '\n' + esc(r.awayName) + '  ' + r.away) + '</p>' + (playing.net ? '<p id="next">' + (guest ? 'Your friend can start another game.' : '') + '</p>' : '') +
      (guest ? '' : btn('again', t ? (r.noScore ? 'Continue to jamboree' : 'Continue to bracket') : r.noScore ? 'Play again' : S.rematch, 'yellow')) + btn('quit', t ? 'Exit tournament' : S.game_quit));
    if (t) H.tournament.result(r.home, r.away, r.won === true);
    if ($('again')) $('again').onclick = function () { if (t) leave(tournament); else { dialog.hidden = true; H.match.restart(); H.match.resume(); } };
    $('quit').onclick = function () { leave(); };
  }

  function pointer(kind) {
    return function (e) {
      if (!playing) return;
      e.preventDefault();
      if (kind === 'down') { try { rink.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } }
      H.match.pointer(kind, e);
    };
  }
  rink.addEventListener('pointerdown', pointer('down'));
  rink.addEventListener('pointermove', pointer('move'));
  rink.addEventListener('pointerup', pointer('up'));
  rink.addEventListener('pointercancel', pointer('cancel'));

  window.addEventListener('keydown', function (e) {
    if (!playing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (dialog.hidden) pauseGame(); else if ($('resume')) resume(); return; }
    if (dialog.hidden && H.match.key(e.code, true)) e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { if (playing) H.match.key(e.code, false); });
  window.addEventListener('blur', function () { if (!playing) return; if (playing.net) H.match.letGo(); else pauseGame(); });

  // ------------------------------------------------------------ screen: size, direction, staying on

  function checkTurn() {
    var portrait = window.innerHeight > window.innerWidth * 1.05;
    turn.hidden = !(portrait && (playing || screenName === 'school' || screenName === 'customise'));
    if (!turn.hidden) pauseGame();
  }
  window.addEventListener('resize', function () { checkTurn(); fitTitle(); if (playing) H.match.fit(); });

  var lock = null;
  function stayAwake(waiting) {
    if (!navigator.wakeLock || !(playing || waiting) || lock && !lock.released) return;
    navigator.wakeLock.request('screen').then(function (l) { if (playing || screenName === 'waiting') lock = l; else l.release(); }).catch(function () {});
  }
  function rest() { if (lock) lock.release(); lock = null; }

  // ------------------------------------------------------------ tournament

  function tournament() {
    var v = H.tournament.view();
    if (!v || v.done && tournament.fresh) return newTournament();
    var cols = v.rounds.map(function (r) {
      return '<div><h3>' + r.title + '</h3>' + r.games.map(function (g) {
        if (!g) return '<div class="game empty">To be decided</div>';
        function side(t, k) {
          return '<div class="' + (g['mine' + k.toUpperCase()] ? 'me' : '') + (g.winner && g.winner !== k ? ' lost' : '') + '"><span>' + esc(t.name) + '</span>' +
            (g.played && !v.jamboree ? '<span>' + g['score' + k.toUpperCase()] + '</span>' : '') + '</div>';
        }
        return '<div class="game' + (g.mineA || g.mineB ? ' mine' : '') + '">' + side(g.a, 'a') + side(g.b, 'b') + (v.jamboree && g.played ? '<small>Played ✓</small>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('');
    show('tournament', '<div class="bar"><h2>' + v.title + '</h2><button class="btn" id="back">Menu</button><button class="btn" id="new">Start over</button><button class="btn yellow" id="next">' + v.button + '</button></div>' +
      '<div class="panel" style="margin-bottom:12px"><b>' + esc(v.status) + '</b><br>' + esc(v.prompt) + '</div><div class="bracket">' + cols + '</div>');
    $('back').onclick = home;
    $('new').onclick = function () {
      if (v.done) return newTournament();
      box('<h2>Start over?</h2><p>Your current games will be cleared.</p>' + btn('yes', 'Start over', 'red') + btn('no', 'Keep playing'));
      $('yes').onclick = function () { dialog.hidden = true; newTournament(); };
      $('no').onclick = function () { dialog.hidden = true; };
    };
    $('next').onclick = function () {
      if (v.done) return newTournament();
      var g = H.tournament.next();
      start({ tournament: true, home: g.home, away: g.away, noScore: g.noScore, period: 120, difficulty: 'MEDIUM', arena: H.settings().arena });
    };
  }

  var event = 0;
  function newTournament() {
    show('tournament', '<div class="bar"><h2>New Tournament</h2><button class="btn" id="back">Menu</button><button class="btn yellow" id="go">Start</button></div>' +
      '<div class="grid2"><div class="panel events" id="events"><span class="label">Event</span>' + H.events().map(function (e, i) { return '<button class="btn" data-e="' + i + '">' + esc(e) + '</button>'; }).join('') + '</div>' +
      teamPicker('mine', S.settings_your_team) + '</div>');
    var ids = [], team = H.favourite(), sel = $('mine').querySelector('select');
    function set(i) { team = i; sel.value = i; crest($('mine').querySelector('canvas'), i); }
    function choose(e) {
      event = e;
      all(ui, '[data-e]').forEach(function (b, i) { b.className = 'btn' + (i === e ? ' yellow' : ''); b.setAttribute('aria-pressed', i === e); });
      var ts = H.eventTeams(e);
      ids = ts.map(function (t) { return t.i; });
      sel.innerHTML = ts.map(function (t) { return '<option value="' + t.i + '">' + esc(t.name) + '</option>'; }).join('');
      set(ids.indexOf(team) >= 0 ? team : ids[0]);
    }
    on('[data-e]', function (b) { choose(+b.getAttribute('data-e')); });
    sel.addEventListener('change', function () { set(+sel.value); });
    all($('mine'), 'button').forEach(function (b, n) { b.addEventListener('click', function () { set(ids[(ids.indexOf(team) + (n ? 1 : ids.length - 1)) % ids.length]); }); });
    $('back').onclick = home;
    $('go').onclick = function () { H.tournament.create(event, team); tournament(); };
    choose(event);
  }

  // ------------------------------------------------------------ Hockey School (same flow as HockeySchoolActivity)

  var speaking = window.speechSynthesis;
  function hush() { if (speaking) speaking.cancel(); }

  function school() {
    var lessons = H.lessons(), at = 0, page = 0, misses = 0, here = 0, answered = false;
    for (var i = lessons.length - 1; i >= 0; i--) if (!lessons[i].stars) at = i;
    show('school', '<div class="school"><aside>' + lessons.map(function (l, n) { return '<button data-l="' + n + '"><b>' + (n + 1) + '. ' + esc(l.title) + '</b><small>' + esc(l.goal) + '</small><span class="stars"></span></button>'; }).join('') + '</aside>' +
      '<section><div class="bar"><h2 id="lt"></h2><span id="count" class="stars" style="letter-spacing:0"></span>' +
      (speaking ? '<label class="check"><input type="checkbox" id="read"' + (H.readAloud() ? ' checked' : '') + '>' + S.school_read + '</label>' : '') +
      '<button class="btn" id="back">' + S.school_close + '</button></div><canvas></canvas><div class="say" id="say" aria-live="polite"></div>' +
      '<div class="row"><button class="btn" id="prev">' + S.school_back + '</button><button class="btn" id="replay"></button><button class="btn yellow" id="next"></button></div></section></div>');
    var canvas = ui.querySelector('canvas'), board = H.school(canvas, tapped);
    closers.push(board.close);
    canvas.addEventListener('pointerdown', function (e) { board.pointer('down', e); });
    canvas.addEventListener('pointermove', function (e) { board.pointer('move', e); });
    canvas.addEventListener('pointerup', function (e) { board.pointer('up', e); });
    canvas.addEventListener('pointercancel', function (e) { board.pointer('cancel', e); });

    function lesson() { return lessons[at]; }
    function q() { return page - lesson().steps.length; }
    function asking() { return q() >= 0 && q() < lesson().quiz.length; }
    function done() { return q() >= lesson().quiz.length; }
    function starText(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(n); }
    function fmt(s) { var a = arguments; return s.replace(/%(\d)\$[sd]/g, function (_, n) { return a[+n]; }); }
    function list() {
      all(ui, 'aside button').forEach(function (b, n) { b.setAttribute('aria-current', n === at); b.querySelector('.stars').textContent = starText(lessons[n].stars); });
    }
    function say(text, colour) { $('say').textContent = text; $('say').style.color = colour || ''; speak(text); }
    function speak(text) {
      if (!speaking || !$('read') || !$('read').checked || !text) return;
      var words = { "X's": 'exes', LW: 'left wing', RW: 'right wing', LD: 'left defence', RD: 'right defence' };
      Object.keys(words).forEach(function (k) { text = text.replace(new RegExp('\\b' + k + '\\b', 'g'), words[k]); });
      text = text.replace(/\b[A-Z]{2,}\b/g, function (w) { return w.toLowerCase(); });
      hush();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-CA'; u.rate = 0.92;
      speaking.speak(u);
      H.duck(0.25, 1500 + 75 * text.length);
    }
    function open(n) { at = n; misses = 0; page = 0; list(); ui.querySelectorAll('aside button')[n].scrollIntoView({ block: 'nearest' }); showPage(false); }
    function go(p) {
      if (p <= lesson().steps.length) misses = 0;
      var forward = p > page;
      page = Math.max(0, p);
      showPage(forward && page < lesson().steps.length);
    }
    function showPage(glide) {
      var l = lesson(), last = at === lessons.length - 1;
      answered = false; here = 0;
      $('lt').textContent = l.title;
      if (done()) {
        var n = H.saveStars(l.id, misses);
        l.stars = Math.max(l.stars, n);
        list();
        $('count').textContent = starText(n);
        say((n === 3 ? S.school_done_perfect : S.school_done) + (last ? ' ' + S.school_done_last : ''), 'var(--yellow)');
      } else if (asking()) {
        $('count').textContent = fmt(S.school_question, q() + 1, l.quiz.length);
        board.ask(at, q());
        say(l.quiz[q()].ask, 'var(--yellow)');
      } else {
        $('count').textContent = fmt(S.school_step, page + 1, l.steps.length);
        board.step(at, page, glide);
        say(l.steps[page]);
      }
      buttons();
    }
    function tapped(x, y) {
      if (!asking() || answered) return;
      H.click();
      var z = lesson().quiz[q()];
      if (board.isCorrect(at, q(), x, y)) return finish(z.yes, 'var(--good)');
      misses++; here++;
      if (here < 2) { board.miss(x, y); say(fmt(S.school_try_again, z.hint)); } else finish(fmt(S.school_reveal, z.hint));
    }
    function finish(text, colour) { answered = true; board.answer(at, q()); say(text, colour); buttons(); }
    function buttons() {
      $('prev').disabled = page === 0;
      $('replay').disabled = asking() ? !answered : page < 1;
      $('replay').textContent = done() ? S.school_try_again_button : S.school_replay;
      $('next').disabled = asking() && !answered;
      $('next').textContent = done() ? (at === lessons.length - 1 ? S.school_first_lesson : S.school_next_lesson) : page === lesson().steps.length - 1 ? S.school_quiz : S.school_next;
    }
    $('prev').onclick = function () { go(page - 1); };
    $('next').onclick = function () { if (done()) open((at + 1) % lessons.length); else go(page + 1); };
    $('replay').onclick = function () {
      if (done()) return go(lesson().steps.length);
      if (asking()) { board.ask(at, q()); board.answer(at, q()); } else { board.step(at, page - 1, false); board.step(at, page, true); }
      speak($('say').textContent);
    };
    if ($('read')) $('read').onchange = function () { H.setReadAloud(this.checked); if (this.checked) speak($('say').textContent); else hush(); };
    on('[data-l]', function (b) { open(+b.getAttribute('data-l')); });
    $('back').onclick = home;
    open(at);
  }

  // ------------------------------------------------------------ Customise Team

  var ZONES = {
    uniform: [['primary', 'Jersey'], ['secondary', 'Stripes'], ['trim', 'Trim'], ['helmet', 'Helmet'], ['sock', 'Socks']],
    logo: [['crestFg', 'Letters'], ['crestBg', 'Badge'], ['crestOutline', 'Outline']]
  };

  function customise() {
    show('customise', '<div class="custom"><div class="bar"><h2>' + S.customise_title + '</h2><button class="btn" id="fav"></button><button class="btn" id="stock">' + S.customise_reset + '</button><button class="btn" id="back">' + S.customise_cancel + '</button><button class="btn yellow" id="ok">' + S.customise_confirm + '</button></div>' +
      '<div class="body"><div class="preview"><canvas></canvas></div><div class="options"><div class="pick panel" style="margin-bottom:10px"><button aria-label="Previous team">‹</button><select aria-label="Team"></select><button aria-label="Next team">›</button></div>' +
      '<div class="panel" id="tab" style="margin-bottom:10px">' + choices([['uniform', S.customise_tab_uniform], ['logo', S.customise_tab_logo]], 'uniform') + '</div><div class="panel" id="opts"></div></div></div></div>');
    var c = H.customise(ui.querySelector('.preview canvas')), st = c.state(), tab = 'uniform', zone = 'primary';
    closers.push(c.close);
    var league = H.settings().league, teams = H.teams(league), sel = ui.querySelector('.options select');
    if (!teams.some(function (t) { return t.i === st.i; })) teams.unshift(H.team(st.i));
    sel.innerHTML = teams.map(function (t) { return '<option value="' + t.i + '">' + esc(t.name) + '</option>'; }).join('');

    function tiles(kind, list, value) {
      return '<div class="tiles" data-kind="' + kind + '">' + list.map(function (p) { return '<button data-v="' + p.id + '" aria-label="' + esc(p.label) + '" aria-pressed="' + (p.id === value) + '"><canvas></canvas></button>'; }).join('') + '</div>';
    }
    function draw() {
      sel.value = st.i;
      $('fav').textContent = st.fav ? S.customise_fav_on + ' ★' : S.customise_fav;
      $('fav').disabled = st.fav;
      var now = c.colour(zone), keep = $('opts').parentNode.scrollTop;
      $('opts').innerHTML = '<span class="label">Colour this part</span>' + choices(ZONES[tab], zone) + '<div class="swatches" style="margin-top:8px">' +
        st.swatches.map(function (s) { return '<button data-c="' + s + '" aria-label="Colour" aria-pressed="' + (s === now) + '"><canvas></canvas></button>'; }).join('') + '</div>' +
        (tab === 'uniform' ? '<span class="label">Pattern</span>' + tiles('pattern', c.patterns, st.pattern)
          : '<span class="label">Badge</span>' + tiles('crest', c.crests, st.crest) + '<span class="label">Frame</span>' + tiles('frame', c.frames, st.frame));
      $('opts').parentNode.scrollTop = keep;
      bindChoices($('opts'), function (v) { zone = v; draw(); });
      all($('opts'), '.swatches button').forEach(function (b) {
        c.tile(b.firstChild, 'swatch', +b.getAttribute('data-c'));
        b.onclick = function () { st = c.setColour(zone, +b.getAttribute('data-c')); draw(); };
      });
      all($('opts'), '.tiles').forEach(function (t) {
        var kind = t.getAttribute('data-kind');
        all(t, 'button').forEach(function (b) {
          c.tile(b.firstChild, kind, b.getAttribute('data-v'));
          b.onclick = function () { st = c[kind](b.getAttribute('data-v')); draw(); };
        });
      });
    }
    function step(d) { var n = teams.map(function (t) { return t.i; }), k = (n.indexOf(st.i) + d + n.length) % n.length; st = c.club(n[k]); draw(); }
    var arrows = all(ui, '.options .pick button');
    arrows[0].onclick = function () { step(-1); };
    arrows[1].onclick = function () { step(1); };
    sel.onchange = function () { st = c.club(+sel.value); draw(); };
    bindChoices($('tab'), function (v) { tab = v; zone = ZONES[v][0][0]; draw(); });
    $('fav').onclick = function () { st = c.makeMine(); draw(); };
    $('stock').onclick = function () { st = c.stock(); draw(); };
    $('back').onclick = home;
    $('ok').onclick = function () { c.confirm(); drawCover(); home(); };
    draw();
  }

  // ------------------------------------------------------------ How to Play

  function help() {
    var rows = [['skate', '#16A34A'], ['shoot', '#DC2626'], ['pass', '#2563EB'], ['hit', '#D97706'], ['rules', '#475569']];
    show('help', '<div class="bar"><h2>' + S.htp_title + '</h2><button class="btn yellow" id="back">' + S.htp_done + '</button></div><div class="help"><div class="panel"><canvas></canvas></div><dl class="panel">' +
      rows.map(function (r) { return '<dt style="background:' + r[1] + '">' + S['htp_' + r[0]] + '</dt><dd>' + esc(S['htp_' + r[0] + '_body']) + '</dd>'; }).join('') +
      '<dd>' + S.htp_tip + '</dd><dt style="background:#475569">KEYBOARD</dt><dd>Arrows or WASD to skate, Space to shoot, K or X to pass, L or C to hit, Left Shift to deke, Esc to pause.</dd></dl></div>');
    var d = H.controlsDiagram(ui.querySelector('canvas'));
    closers.push(d.close);
    $('back').onclick = home;
  }

  // ------------------------------------------------------------

  if (/[?&]debug/.test(location.search)) H.debug(true);
  history.replaceState(null, '');
  drawCover();
  menu();
  // A link from a friend: everything is filled in, one tap to go (which is also what lets the sound play).
  var invite = /[?&]join=([A-Za-z0-9]{5})(&|$)/.exec(location.search);
  if (invite) { history.replaceState(null, '', location.pathname); online('', invite[1].toUpperCase()); }
  // Keeps a copy on the tablet, so the game also starts without internet.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' && !/[?&]nosw/.test(location.search) || /[?&]sw/.test(location.search)))
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
})();
