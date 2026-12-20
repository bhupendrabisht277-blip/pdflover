/* PDFMINT Engage — Like, Subscribe and Comment.
   Free Firebase (Spark) backend, no login for visitors.
   Like + comment counts always come from Firestore — never hardcoded.
   If the Firebase CDN is blocked, the section still renders in a degraded
   state (Like disabled, comments unavailable) and nothing breaks. */
'use strict';
(function(){
  try{
    if(window.__pdfmintEngage) return;
    window.__pdfmintEngage = true;
    if(document.getElementById('pdfmint-engage')) return;

    var L = window.PDFLover;
    var esc = (L && L.esc) ? L.esc : function(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
    var main = document.querySelector('main');
    if(!main) return;

    var page = window.location.pathname || '/';
    var pageKey = encodeURIComponent(page);
    var likedKey = 'pdfmint-liked:' + pageKey;
    var liked = false;
    try{ liked = window.localStorage.getItem(likedKey) === '1'; }catch(e){ liked = false; }

    /* ---------- Firebase (compat CDN, loaded by app.js) ---------- */
    var FIREBASE_CONFIG = {
      apiKey: "AIzaSyC6DEu0aJOroWWYhUimUdCCbGjxHWjaJ3c",
      authDomain: "pdfmint-d1b74.firebaseapp.com",
      projectId: "pdfmint-d1b74",
      storageBucket: "pdfmint-d1b74.firebasestorage.app",
      messagingSenderId: "1004152434388",
      appId: "1:1004152434388:web:b703c4f987b15a56669541"
    };
    var db = null;
    try{
      if(window.firebase){
        if(!window.firebase.apps || !window.firebase.apps.length) window.firebase.initializeApp(FIREBASE_CONFIG);
        db = window.firebase.firestore();
      }
    }catch(e){ db = null; }

    /* ---------- Public visitor counter (corner pill) ----------
       Real total from Firestore, never hardcoded. A browser is counted
       once only (localStorage flag); the site owner's own browser is
       never counted after he opens the site once with ?owner=1.
       Bots/headless browsers are shown the total but not counted.
       Only the running total is stored on the server — no personal data. */
    (function(){
      var pill = document.createElement('div');
      pill.id = 'pdfmint-visitor-count';
      pill.setAttribute('aria-label', 'Total visitors');
      pill.title = 'Total visitors';
      pill.style.cssText = 'position:absolute;left:12px;top:12px;z-index:9000;'
        + 'background:rgba(0,107,69,.94);color:#fff;font-size:13px;font-weight:700;'
        + 'padding:7px 12px;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.25);'
        + 'pointer-events:none;font-family:inherit;line-height:1.2';
      pill.textContent = 'Visitors: …';
      document.documentElement.appendChild(pill);
      /* Keep the pill in the bottom-left screen corner. position:fixed
         alone proved unreliable on this page (it anchored to the end of
         the document), so place it explicitly and follow scrolling. */
      function placePill(){
        try{
          var y = (window.scrollY || window.pageYOffset || 0)
            + window.innerHeight - pill.offsetHeight - 12;
          pill.style.top = Math.max(12, y) + 'px';
        }catch(e){}
      }
      placePill();
      window.addEventListener('scroll', placePill, {passive: true});
      window.addEventListener('resize', placePill);
      setTimeout(placePill, 500);
      setTimeout(placePill, 2000);
      function renderVisitors(n){
        var txt;
        try{ txt = Number(n).toLocaleString('en-IN'); }catch(e){ txt = String(n); }
        pill.textContent = '👥 Visitors: ' + txt;
        placePill();
      }
      if(!db){ pill.style.display = 'none'; return; }
      var storageOk = false, isOwner = false, alreadyCounted = false;
      try{
        window.localStorage.setItem('pdfmint-storage-test', '1');
        window.localStorage.removeItem('pdfmint-storage-test');
        storageOk = true;
        if(/[?&]owner=1(&|$)/.test(window.location.search || '')){
          window.localStorage.setItem('pdfmint-owner', '1');
          window.localStorage.setItem('pdfmint-visitor-counted', '1');
        }
        isOwner = window.localStorage.getItem('pdfmint-owner') === '1';
        alreadyCounted = window.localStorage.getItem('pdfmint-visitor-counted') === '1';
      }catch(e){ storageOk = false; }
      var isBot = false;
      try{
        isBot = !!navigator.webdriver
          || /bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent || '');
      }catch(e){ isBot = false; }
      var visitorRef = db.collection('likes').doc(encodeURIComponent('/__site_visitors__'));
      function readVisitors(){
        visitorRef.get().then(function(snap){
          var d = snap.exists ? snap.data() : null;
          renderVisitors((d && typeof d.count === 'number') ? d.count : 0);
        }).catch(function(){ pill.style.display = 'none'; });
      }
      if(storageOk && !isOwner && !alreadyCounted && !isBot){
        db.runTransaction(function(tx){
          return tx.get(visitorRef).then(function(snap){
            var cur = (snap.exists && typeof snap.data().count === 'number') ? snap.data().count : 0;
            if(!snap.exists){ tx.set(visitorRef, {count: 1}); return 1; }
            tx.update(visitorRef, {count: cur + 1});
            return cur + 1;
          });
        }).then(function(newCount){
          try{ window.localStorage.setItem('pdfmint-visitor-counted', '1'); }catch(e){}
          renderVisitors(newCount);
        }).catch(function(){ readVisitors(); });
      } else {
        readVisitors();
      }
    })();

    /* ---------- Section markup (static strings only — no user data) ---------- */
    var HEART = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>';
    var BELL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
    var style = document.createElement('style');
    style.textContent = '.engage{background:#fff;border:1px solid var(--line,#b7e5cb);border-radius:16px;padding:24px;margin:0 0 34px}'
      + '.engage h2{margin:0 0 4px;font-size:24px;font-weight:800}'
      + '.engage h3{margin:22px 0 8px;font-size:19px;font-weight:800}'
      + '.engage-note{color:var(--muted,#555);margin:0 0 16px;font-size:14px}'
      + '.engage-actions{display:flex;gap:12px;flex-wrap:wrap;align-items:center}'
      + '.engage-actions .btn{padding:12px 22px;font-size:16px}'
      + '.engage-actions .btn svg{vertical-align:-3px;margin-right:6px}'
      + '.engage-actions .btn.liked{background:var(--green-dark,#00875a)}'
      + '.engage-actions .btn.liked svg{fill:currentColor}'
      + '.engage-count{font-size:18px;font-weight:800;color:var(--green-dark,#00875a)}'
      + '.engage-count.err{font-size:13.5px;font-weight:400;color:#a33}'
      + '.engage-msg{font-size:13.5px;color:#a33;margin:10px 0 0}'
      + '.engage-muted{font-size:14px;color:#888}'
      + '.engage-cmt{border-top:1px solid #eee;padding:10px 0}'
      + '.engage-cmt b{font-size:14px}'
      + '.engage-cmt time{font-size:12px;color:#999;margin-left:6px}'
      + '.engage-cmt p{margin:4px 0 0;font-size:14px;line-height:1.5;white-space:pre-wrap;word-break:break-word}'
      + '.engage input[type=text]{flex:1;min-width:200px}'
      + '@media(max-width:760px){.engage{padding:18px}}';
    document.head.appendChild(style);

    var sec = document.createElement('section');
    sec.id = 'pdfmint-engage';
    sec.className = 'engage';
    sec.setAttribute('aria-label', 'Like, Subscribe aur Comment');
    sec.innerHTML = '<h2>Like, Subscribe aur Comment</h2>'
      + '<p class="engage-note">Like aur comment is page ke liye hain — aapko login nahi karna padta.</p>'
      + '<div class="engage-actions">'
      + '<button id="eg-like" class="btn" type="button" disabled>' + HEART + '<span id="eg-like-label">Like</span></button>'
      + '<span id="eg-like-count" class="engage-count">…</span>'
      + '<button id="eg-sub" class="btn green" type="button">' + BELL + 'Subscribe</button>'
      + '</div>'
      + '<p id="eg-msg" class="engage-msg"></p>'
      + '<div class="engage-comments"><h3>Comments</h3>'
      + '<form id="eg-form">'
      + '<div class="row"><label>Naam</label><input id="eg-name" type="text" maxlength="50" placeholder="Aapka naam" required></div>'
      + '<div class="row"><label>Comment</label><textarea id="eg-text" maxlength="500" placeholder="Apni comment likho..." required></textarea></div>'
      + '<button class="btn" type="submit">Comment Post Karo</button>'
      + '</form>'
      + '<p id="eg-form-msg" class="engage-msg"></p>'
      + '<div id="eg-list"><p class="engage-muted">Comments load ho rahe hain…</p></div>'
      + '</div>';
    main.appendChild(sec);

    var likeBtn = document.getElementById('eg-like');
    var likeLabel = document.getElementById('eg-like-label');
    var likeCount = document.getElementById('eg-like-count');
    var subBtn = document.getElementById('eg-sub');
    var msgEl = document.getElementById('eg-msg');
    var formEl = document.getElementById('eg-form');
    var nameEl = document.getElementById('eg-name');
    var textEl = document.getElementById('eg-text');
    var formMsg = document.getElementById('eg-form-msg');
    var listEl = document.getElementById('eg-list');

    function setMsg(t){ if(msgEl) msgEl.textContent = t || ''; }
    function setFormMsg(t){ if(formMsg) formMsg.textContent = t || ''; }

    /* ---------- Like ---------- */
    var count = 0, likeBusy = false, likeRef = null;
    function renderLike(){
      likeCount.textContent = String(count);
      likeCount.className = 'engage-count';
      likeLabel.textContent = liked ? 'Liked' : 'Like';
      if(liked) likeBtn.classList.add('liked'); else likeBtn.classList.remove('liked');
      likeBtn.disabled = false;
    }
    function likeUnavailable(){
      likeBtn.disabled = true;
      likeCount.textContent = 'Likes abhi load nahi ho rahe';
      likeCount.className = 'engage-count err';
    }
    if(db){
      likeRef = db.collection('likes').doc(pageKey);
      likeRef.get().then(function(snap){
        var d = snap.exists ? snap.data() : null;
        count = (d && typeof d.count === 'number') ? d.count : 0;
        renderLike();
      }).catch(function(){ likeUnavailable(); });
    } else {
      likeUnavailable();
    }
    likeBtn.addEventListener('click', function(){
      if(!db || !likeRef || likeBusy) return;
      var delta = liked ? -1 : 1;
      if(delta === -1 && count <= 0){
        liked = false;
        try{ window.localStorage.removeItem(likedKey); }catch(e){}
        renderLike();
        return;
      }
      likeBusy = true; likeBtn.disabled = true; setMsg('');
      db.runTransaction(function(tx){
        return tx.get(likeRef).then(function(snap){
          var cur = (snap.exists && typeof snap.data().count === 'number') ? snap.data().count : 0;
          if(!snap.exists && delta === 1){ tx.set(likeRef, {count: 1}); return 1; }
          var next = Math.max(0, cur + delta);
          tx.update(likeRef, {count: next});
          return next;
        });
      }).then(function(newCount){
        count = newCount;
        liked = !liked;
        try{ if(liked) window.localStorage.setItem(likedKey, '1'); else window.localStorage.removeItem(likedKey); }catch(e){}
        likeBusy = false;
        renderLike();
      }, function(){
        likeBusy = false;
        likeBtn.disabled = false;
        setMsg('Like save nahi hua — phir try karo.');
      });
    });

    /* ---------- Comments ---------- */
    function tsMs(ts){
      if(!ts) return 0;
      if(typeof ts.toMillis === 'function'){ try{ return ts.toMillis(); }catch(e){ return 0; } }
      if(ts instanceof Date) return ts.getTime();
      if(typeof ts === 'number') return ts;
      return 0;
    }
    function fmtDate(ts){
      var ms = tsMs(ts);
      if(!ms) return 'Abhi';
      try{ return new Date(ms).toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'}); }
      catch(e){ return ''; }
    }
    function renderList(arr){
      if(!arr.length){
        listEl.innerHTML = '<p class="engage-muted">Pehli comment karo!</p>';
        return;
      }
      listEl.innerHTML = arr.map(function(c){
        return '<div class="engage-cmt"><b>' + esc(c.name || 'Anonymous') + '</b><time>' + esc(fmtDate(c.ts)) + '</time><p>' + esc(c.text || '') + '</p></div>';
      }).join('');
    }
    function loadComments(){
      if(!db){
        listEl.innerHTML = '<p class="engage-muted">Comments abhi load nahi ho rahe.</p>';
        formEl.style.display = 'none';
        return;
      }
      db.collection('comments').where('page', '==', page).limit(100).get().then(function(qs){
        var arr = [];
        qs.forEach(function(d){ var c = d.data() || {}; arr.push({name: c.name, text: c.text, ts: c.ts}); });
        arr.sort(function(a, b){ return tsMs(b.ts) - tsMs(a.ts); });
        renderList(arr.slice(0, 20));
      }).catch(function(){
        listEl.innerHTML = '<p class="engage-muted">Comments abhi load nahi ho rahe.</p>';
      });
    }
    loadComments();
    formEl.addEventListener('submit', function(ev){
      ev.preventDefault();
      setFormMsg('');
      var name = (nameEl.value || '').trim().slice(0, 50);
      var text = (textEl.value || '').trim().slice(0, 500);
      if(!name || !text){ setFormMsg('Naam aur comment dono likho.'); return; }
      if(!db){ setFormMsg('Comments abhi available nahi hain.'); return; }
      var btn = formEl.querySelector('button[type=submit]');
      if(btn) btn.disabled = true;
      db.collection('comments').add({
        page: page,
        name: name,
        text: text,
        ts: window.firebase.firestore.FieldValue.serverTimestamp()
      }).then(function(){
        textEl.value = '';
        if(btn) btn.disabled = false;
        setFormMsg('Comment post ho gayi. Shukriya!');
        loadComments();
      }, function(err){
        if(btn) btn.disabled = false;
        setFormMsg('Comment post nahi hui: ' + (err && err.message ? err.message : 'phir try karo.'));
      });
    });

    /* ---------- Subscribe (existing OneSignal prompt, nothing else) ---------- */
    subBtn.addEventListener('click', function(){
      if(window.OneSignalDeferred){
        try{
          window.OneSignalDeferred.push(function(OneSignal){
            try{ OneSignal.Slidedown.promptPush(); }
            catch(e){ setMsg('Notifications abhi available nahi hain.'); }
          });
        }catch(e){ setMsg('Notifications abhi available nahi hain.'); }
      } else {
        setMsg('Notifications abhi available nahi hain.');
      }
    });
    setTimeout(function(){
      if(!window.OneSignalDeferred){
        subBtn.disabled = true;
        setMsg('Notifications abhi available nahi hain.');
      }
    }, 2000);
  }catch(e){ /* silent — engage must never break the page */ }
})();
