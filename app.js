(function(){
  const LS_KEYS={THEME:'vh_theme',FAVS:'vh_favs',PLAYLIST:'vh_playlist',POS:'vh_positions'};

  function qs(sel){return document.querySelector(sel)}
  function qsa(sel){return Array.from(document.querySelectorAll(sel))}

  const state={videos:[],favorites:new Set(),playlist:[],positions:{},uploads:[]};

  function loadState(){
    try{
      const favs=JSON.parse(localStorage.getItem(LS_KEYS.FAVS)||'[]');
      state.favorites=new Set(favs);
      state.playlist=JSON.parse(localStorage.getItem(LS_KEYS.PLAYLIST)||'[]');
      state.positions=JSON.parse(localStorage.getItem(LS_KEYS.POS)||'{}');
    }catch(e){console.warn('Unable to load saved state',e)}
  }
  function saveState(){
    localStorage.setItem(LS_KEYS.FAVS,JSON.stringify(Array.from(state.favorites)));
    localStorage.setItem(LS_KEYS.PLAYLIST,JSON.stringify(state.playlist));
    localStorage.setItem(LS_KEYS.POS,JSON.stringify(state.positions));
  }

  function initVideos(){
    const cards=qsa('.card');
    state.videos=cards.map(card=>createVideoItemFromCard(card));
    state.uploads.forEach(upload=>{
      const card=createVideoCard(upload);
      qs('#videos').appendChild(card);
      state.videos.push(createVideoItemFromCard(card));
    });
  }

  function createVideoItemFromCard(card){
    const id=card.dataset.id||crypto.randomUUID();
    if(!card.dataset.id) card.dataset.id=id;
    const title=card.querySelector('h3').innerText.trim();
    const videoEl=card.querySelector('video');
    const src=videoEl.dataset.src||videoEl.currentSrc||videoEl.querySelector('source')?.src;
    return {id,title,src,card,videoEl};
  }

  function createVideoCard(item){
    const card=document.createElement('div');
    card.className='card';
    card.dataset.id=item.id;
    card.innerHTML=`
      <div class="media-wrap">
        <video muted preload="metadata" src="${item.src}" poster="">
          <source src="${item.src}" type="video/mp4">
        </video>
        <button class="play-overlay" aria-label="Open player">▶</button>
      </div>
      <h3>${item.title}</h3>
      <div class="card-controls">
        <button class="fav-btn" aria-pressed="false" title="Add to favorites">♡</button>
        <button class="add-playlist-btn" title="Add to playlist">＋</button>
      </div>
    `;
    return card;
  }

  function applyFavoritesUI(){
    state.videos.forEach(v=>{
      const btn=v.card.querySelector('.fav-btn');
      const pressed=state.favorites.has(v.id);
      btn.setAttribute('aria-pressed',pressed? 'true':'false');
      btn.textContent=pressed? '❤':'♡';
    });
  }

  function updateStatus(message){
    const status=qs('#status-message');
    if(status){status.textContent=message}
  }

  function sortVideos(videos, method){
    return [...videos].sort((a,b)=>{
      if(method==='favorites'){
        const aFav=state.favorites.has(a.id);
        const bFav=state.favorites.has(b.id);
        if(aFav!==bFav) return aFav? -1:1;
      }
      return a.title.localeCompare(b.title);
    });
  }

  function filterAndRender(){
    const query=qs('#search').value.trim().toLowerCase();
    const favoritesOnly=qs('#favorites-filter').checked;
    const sortMethod=qs('#sort-select').value;

    const results=state.videos.filter(v=>{
      const matchesQuery=v.title.toLowerCase().includes(query);
      const matchesFavorite=!favoritesOnly || state.favorites.has(v.id);
      return matchesQuery && matchesFavorite;
    });

    const sorted=sortVideos(results, sortMethod);
    const container=qs('#videos');
    sorted.forEach(v=>container.appendChild(v.card));
    state.videos.forEach(v=>{ v.card.style.display= sorted.includes(v)? 'block':'none'; });
    updateStatus(sorted.length===0 ? 'No videos match your filters. Try a different search or disable favorites-only.' : `Showing ${sorted.length} videos. ${state.favorites.size} favorites saved, ${state.playlist.length} items in playlist.`);
  }

  function setupEventHandlers(){
    qs('#search').addEventListener('input',()=>filterAndRender());
    qs('#favorites-filter').addEventListener('change',()=>filterAndRender());
    qs('#sort-select').addEventListener('change',()=>filterAndRender());

    qs('#theme-toggle').addEventListener('click',toggleTheme);
    qs('#playlist-toggle').addEventListener('click',togglePlaylistPanel);
    qs('#upload-button').addEventListener('click',()=>qs('#upload-input').click());
    qs('#upload-input').addEventListener('change',e=>handleUploadFiles(e.target.files));
    setupDragDrop();

    const modal=qs('#video-modal');
    qs('#modal-close').addEventListener('click',closeModal);
    modal.addEventListener('click',e=>{ if(e.target===modal) closeModal(); });

    qs('#clear-playlist').addEventListener('click',()=>{ state.playlist=[]; saveState(); renderPlaylist(); filterAndRender(); });

    qs('#playlist').addEventListener('click',e=>{
      const li=e.target.closest('li[data-index]'); if(!li) return;
      const action = e.target.dataset.action;
      const index=Number(li.dataset.index);
      if(action==='remove'){ removePlaylistItem(index); return; }
      const item=state.playlist[index]; if(item) openModal(item);
    });

    window.addEventListener('keydown',e=>{
      if(e.key==='/' && document.activeElement!==qs('#search')){ e.preventDefault(); qs('#search').focus(); }
      if(e.key==='Escape' && !modal.classList.contains('hidden')){ closeModal(); }
      if(!modal.classList.contains('hidden')){
        const mv=qs('#modal-video');
        if(!mv) return;
        if(e.key===' '){ e.preventDefault(); mv.paused? mv.play(): mv.pause(); }
        if(e.key.toLowerCase()==='f'){ e.preventDefault(); mv.requestFullscreen?.(); }
        if(e.key.toLowerCase()==='j'){ mv.currentTime=Math.max(0, mv.currentTime-5); }
        if(e.key.toLowerCase()==='l'){ mv.currentTime=Math.min(mv.duration||0, mv.currentTime+5); }
        if(e.key.toLowerCase()==='k'){ mv.paused? mv.play(): mv.pause(); }
      }
    });

    state.videos.forEach(v=>setupCardEvents(v));
  }

  function setupCardEvents(v){
    const fav=v.card.querySelector('.fav-btn');
    const addBtn=v.card.querySelector('.add-playlist-btn');
    const playOverlay=v.card.querySelector('.play-overlay');
    const vidEl=v.videoEl;

    fav.addEventListener('click',()=>{
      if(state.favorites.has(v.id)) state.favorites.delete(v.id); else state.favorites.add(v.id);
      applyFavoritesUI(); saveState(); filterAndRender();
    });

    addBtn.addEventListener('click',()=>{
      state.playlist.push({id:v.id,title:v.title,src:v.src}); saveState(); renderPlaylist(); filterAndRender();
    });

    playOverlay.addEventListener('click',()=>openModal(v));

    if('IntersectionObserver' in window){
      const io=new IntersectionObserver((entries,obs)=>{
        entries.forEach(entry=>{
          if(entry.isIntersecting){
            const src=vidEl.dataset.src;
            if(src && !vidEl.src){ vidEl.src=src; }
            obs.unobserve(entry.target);
          }
        });
      },{rootMargin:'100px'});
      io.observe(vidEl);
    } else {
      const src=vidEl.dataset.src;
      if(src && !vidEl.src) vidEl.src=src;
    }
  }

  function setupDragDrop(){
    const dropArea=qs('#drag-drop-area');
    if(!dropArea) return;
    const events=['dragenter','dragover','dragleave','drop'];
    events.forEach(name=>dropArea.addEventListener(name,e=>{
      e.preventDefault(); e.stopPropagation();
    }));

    dropArea.addEventListener('dragover',()=>dropArea.classList.add('drag-over'));
    dropArea.addEventListener('dragleave',()=>dropArea.classList.remove('drag-over'));
    dropArea.addEventListener('drop',e=>{
      dropArea.classList.remove('drag-over');
      handleUploadFiles(e.dataTransfer.files);
    });
    dropArea.addEventListener('keydown',e=>{
      if(e.key==='Enter' || e.key===' ') { e.preventDefault(); qs('#upload-input').click(); }
    });
  }

  function handleUploadFiles(files){
    if(!files || files.length===0) return;
    Array.from(files).forEach(file=>{
      if(!file.type.startsWith('video/')) return;
      const src=URL.createObjectURL(file);
      const id=`upload-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
      const title=file.name.replace(/\.[^/.]+$/, '');
      const upload={id,title,src,filename:file.name};
      state.uploads.push(upload);
      const card=createVideoCard(upload);
      qs('#videos').appendChild(card);
      const videoItem=createVideoItemFromCard(card);
      state.videos.push(videoItem);
      setupCardEvents(videoItem);
    });
    filterAndRender();
    updateStatus('Uploaded and added to your library. Use the filters or playlist to continue.');
  }

  function togglePlaylistPanel(){
    const panel=qs('#playlist-panel');
    const hidden=panel.getAttribute('aria-hidden')==='true';
    panel.setAttribute('aria-hidden', hidden? 'false':'true');
  }

  function removePlaylistItem(index){
    state.playlist.splice(index,1); saveState(); renderPlaylist(); filterAndRender();
  }

  function openModal(video){
    const modal=qs('#video-modal');
    const mv=qs('#modal-video');
    mv.src=video.src;
    mv.setAttribute('data-video-id',video.id);
    qs('#modal-title').innerText=video.title||'';
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden','false');

    function restoreTime(){
      const position=state.positions[video.id] || 0;
      if(position && mv.duration > position){ mv.currentTime = position; }
      mv.removeEventListener('loadedmetadata',restoreTime);
    }
    mv.addEventListener('loadedmetadata',restoreTime);
    mv.play().catch(()=>{});

    mv.removeEventListener('timeupdate',persistPosition);
    mv.removeEventListener('ended',clearPositionOnEnd);
    mv.addEventListener('timeupdate',persistPosition);
    mv.addEventListener('ended',clearPositionOnEnd);
  }

  function persistPosition(){
    const mv=qs('#modal-video');
    const id=mv.getAttribute('data-video-id');
    if(id){ state.positions[id]=mv.currentTime; saveState(); }
  }

  function clearPositionOnEnd(){
    const mv=qs('#modal-video');
    const id=mv.getAttribute('data-video-id');
    if(id){ delete state.positions[id]; saveState(); }
  }

  function closeModal(){
    const modal=qs('#video-modal');
    const mv=qs('#modal-video');
    if(mv){ persistPosition(); mv.pause(); mv.removeAttribute('data-video-id'); mv.src=''; }
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden','true');
  }

  function toggleTheme(){
    const isCurrentlyLight = document.documentElement.classList.contains('light');
    const nextTheme = isCurrentlyLight ? 'dark' : 'light';
    setTheme(nextTheme);
  }

  function setTheme(theme){
    if(theme==='light'){
      document.documentElement.classList.add('light');
      qs('#theme-toggle').textContent='☀️';
    } else {
      document.documentElement.classList.remove('light');
      qs('#theme-toggle').textContent='🌓';
    }
    localStorage.setItem(LS_KEYS.THEME, theme);
  }

  function applyThemeFromStorage(){
    const stored=localStorage.getItem(LS_KEYS.THEME);
    if(stored){
      setTheme(stored);
      return;
    }
    const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
    setTheme(prefersLight? 'light':'dark');
  }

  function renderPlaylist(){
    const ul=qs('#playlist');
    ul.innerHTML='';
    if(state.playlist.length===0){
      ul.innerHTML='<li class="empty-playlist">No playlist items yet. Add videos to build your queue.</li>';
      return;
    }
    state.playlist.forEach((item,index)=>{
      const li=document.createElement('li');
      li.dataset.index=index;
      li.innerHTML=`<span class="playlist-item-title">${item.title}</span><button data-action="remove" aria-label="Remove ${item.title} from playlist">✕</button>`;
      ul.appendChild(li);
    });
  }

  function init(){
    loadState(); applyThemeFromStorage(); initVideos(); applyFavoritesUI(); setupEventHandlers(); renderPlaylist(); filterAndRender();
  }

  document.addEventListener('DOMContentLoaded',init);
})();