(() => {
  const time = document.getElementById('romaTime');
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone:'Europe/Rome', hour:'2-digit', minute:'2-digit' });
  function tick() { time.textContent = 'Roma ' + clock.format(); }
  tick();
  setInterval(tick, 15000);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const themeSwitch = document.querySelector('.theme-switch');
  const currentTheme = root.dataset.theme || 'light';
  const selectedTheme = themeSwitch.querySelector('input[value="' + currentTheme + '"]');
  if (selectedTheme) selectedTheme.checked = true;
  themeSwitch.addEventListener('change', ({target}) => {
    if (!target.matches('input[name="theme"]')) return;
    if (target.value === 'light') delete root.dataset.theme;
    else root.dataset.theme = target.value;
    try { localStorage.setItem('portfolio-theme', target.value); } catch {}
  });
  const projectPreview = ['localhost', '127.0.0.1', 'dev.matteobatocchi.it'].includes(location.hostname) || location.protocol === 'file:';

  let motionEnabled = false;
  function refreshMotion() {
    motionEnabled = projectPreview || !reduce.matches;

  }
  let marqueePaused = false;
  try { marqueePaused = localStorage.getItem('portfolio-marquee-paused') === 'true'; } catch {}
  const marqueeToggle = document.querySelector('.marquee-toggle');
  function refreshMarqueeToggle() {
    const action = marqueePaused ? 'Resume scrolling titles' : 'Pause scrolling titles';
    marqueeToggle.setAttribute('aria-label', action);
    marqueeToggle.title = action;
    marqueeToggle.dataset.paused = String(marqueePaused);
  }
  marqueeToggle.addEventListener('click', () => {
    marqueePaused = !marqueePaused;
    refreshMarqueeToggle();
    try { localStorage.setItem('portfolio-marquee-paused', String(marqueePaused)); } catch {}
  });
  document.documentElement.classList.add('motion-enabled');
  refreshMarqueeToggle();
  refreshMotion();
  reduce.addEventListener('change', refreshMotion);
  const tracks = Array.from(document.querySelectorAll('.marquee-track'), el => ({el,offset:0,loop:0,drag:null,suppress:false,visible:true}));
  function measure(item) {
    const children=item.el.children;
    const repeat = item.el.classList.contains("marquee-with-images") ? 1 : 2;
    item.loop = children.length > repeat ? children[repeat].offsetLeft - children[0].offsetLeft : 0;
  }
  function apply(item) {
    if (!item.loop) return;
    item.offset = -(((-item.offset % item.loop) + item.loop) % item.loop);
    item.el.style.transform = 'translate3d(' + item.offset + 'px,0,0)';
  }
  const watcher = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for(const entry of entries) { const i=tracks.find(t=>t.el===entry.target); if(i) i.visible=entry.isIntersecting; }
  }) : null;
  let last=0;
  function animate(now) {
    const delta=last?Math.min((now-last)/1000,.05):0; last=now;
    if(!marqueePaused && !document.hidden) for(const item of tracks) {
      if(item.visible && !item.drag && !item.labHover && !item.labFocus){ item.offset-=30*delta; apply(item); }
    }
    requestAnimationFrame(animate);
  }
  for(const item of tracks) {
    const el=item.el;
    const minimumCopies = el.classList.contains("marquee-with-images") ? 4 : 12;
    while (el.children.length < minimumCopies && el.firstElementChild) {
      const copy = el.firstElementChild.cloneNode(true);
      const copyLink = copy.querySelector('.quantum-tool-link');
      if (copyLink) {
        copy.setAttribute('aria-hidden', 'true');
        copyLink.tabIndex = -1;
      }
      el.appendChild(copy);
    }
    const lab = el.querySelector('.quantum-tool-link');
    if (lab) {
      el.addEventListener('pointerover', e => { item.labHover = !!e.target.closest('.quantum-tool-link'); });
      el.addEventListener('pointerleave', () => { item.labHover = false; });
      lab.addEventListener('focus', () => {
        if (!lab.matches(':focus-visible')) return;
        item.labFocus = true;
        const x = lab.getBoundingClientRect().left - el.getBoundingClientRect().left;
        item.offset = Math.min(0, 18 - x);
        apply(item);
      });
      lab.addEventListener('blur', () => { item.labFocus = false; });
    }
    measure(item); watcher?.observe(el);
    const resize = new ResizeObserver(() => { measure(item); apply(item); });
    resize.observe(el);
    el.addEventListener('pointerdown', e => {
      if(e.button!==0) return;
      item.suppress=false;
      if(e.target.closest('.quantum-tool-link')) return;
      item.drag={x:e.clientX,offset:item.offset,id:e.pointerId,moved:false};
    });
    el.addEventListener('pointermove', e => {
      const d=item.drag;
      if(!d || d.id!==e.pointerId) return;
      if(!d.moved && Math.abs(e.clientX-d.x)<7) return;
      if(!d.moved){ d.moved=true; el.setPointerCapture(e.pointerId); }
      item.offset=d.offset+e.clientX-d.x; apply(item);
    });
    function stop(e){if(item.drag?.id!==e.pointerId) return; item.suppress=item.drag.moved; item.drag=null;}
    el.addEventListener('pointerup',stop); el.addEventListener('pointercancel',stop); el.addEventListener('pointerleave',e=>{if(item.drag&&!item.drag.moved)stop(e);});
    el.addEventListener('click',e=>{if(item.suppress){e.preventDefault(); e.stopPropagation(); item.suppress=false;}},true);
  }
  requestAnimationFrame(animate);
  // Shorter cards free up the area underneath without cropping the next row.
  if ('ResizeObserver' in window) {
    document.querySelectorAll('[data-pack-gallery]').forEach(grid => {
      const cells = [...grid.children];
      grid.classList.add('is-packed');
      const measure = new ResizeObserver(entries => {
        for (const { target } of entries) {
          const height = target.getBoundingClientRect().height;
          if (!height) continue;
          const rows = String(Math.ceil(height));
          if (target.style.getPropertyValue('--gallery-rows') !== rows) {
            target.style.setProperty('--gallery-rows', rows);
          }
        }
      });
      cells.forEach(cell => measure.observe(cell, { box: 'border-box' }));
    });
  }

  const inlineVideos = [...document.querySelectorAll('.gallery-video[data-src]')];
  inlineVideos.forEach(video => {
    const folder = video.closest('.project-section');
    let inView = false;
    let resume = true;
    function update() {
      if (!inView || !folder.open || document.hidden) {
        if (!video.paused) { resume = true; video.pause(); }
        return;
      }
      if (!video.getAttribute('src')) video.src = video.dataset.src;
      if (resume && motionEnabled && video.paused) {
        video.play().catch(() => { /* Keep native controls if autoplay is blocked. */ });
      }
    }
    video.addEventListener('pause', () => {
      if (inView && folder.open && !document.hidden && motionEnabled) resume = false;
    });
    video.addEventListener('play', () => { resume = true; });
    folder.addEventListener('toggle', update);
    document.addEventListener('visibilitychange', update);
    reduce.addEventListener('change', () => {
      if (!motionEnabled && !video.paused) video.pause();
      else update();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        update();
      }, { threshold: 0.1 }).observe(video);
    } else {
      inView = true;
      update();
    }
  });

  document.querySelectorAll('.project-motion').forEach(panel => {
    const stage = panel.querySelector('.motion-stage');
    let video;
    function loadVideo() {
      if (video) return video;
      video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.poster = stage.dataset.poster;
      video.addEventListener('error', () => {
        if (stage.querySelector('.motion-fallback')) return;
        const link = document.createElement('a');
        link.className = 'motion-fallback';
        link.href = stage.dataset.video;
        link.textContent = 'Open MP4 directly';
        stage.append(link);
      });
      video.src = stage.dataset.video;
      stage.append(video);
      return video;
    }
    panel.querySelector('summary').addEventListener('click', event => {
      if (panel.open || event.defaultPrevented) return;
      event.preventDefault();
      panel.open = true;
      loadVideo().play().catch(() => { /* Keep native controls if playback is blocked. */ });
    });
    panel.addEventListener('toggle', () => {
      if (panel.open) loadVideo();
      else video?.pause();
    });
    panel.closest('.project-section').addEventListener('toggle', event => {
      if (!event.currentTarget.open) video?.pause();
    });
  });
})();

(() => {
  const values = document.querySelector('#voyagerCoordinates');
  const source = document.querySelector('#voyagerData');
  if (!values || !source) return;
  const { epoch, coordinates } = JSON.parse(source.textContent);
  const positionTime = Date.parse(epoch);
  const fields = ['RA', 'DEC', ''];
  const positionFields = fields.map(() => document.createElement("span"));
  values.replaceChildren(...positionFields);
  function showPosition(numbers) {
    if (values.firstElementChild !== positionFields[0]) values.replaceChildren(...positionFields);
    numbers.forEach((number, i) => {
      const next = fields[i] ? fields[i] + ' ' + number + '°' : number + ' AU';
      if (positionFields[i].textContent !== next) positionFields[i].textContent = next;
    });
  }
  function updateVoyager() {
    const day = (Date.now() - positionTime) / 86400000;
    if (day < 0 || day >= coordinates.length - 1) {
      values.textContent = 'Ephemeris unavailable';
      return;
    }
    const i = Math.floor(day), f = day - i;
    const [ra, dec, range] = coordinates[i].map((x, k) => x + (coordinates[i + 1][k] - x) * f);
    showPosition([ra.toFixed(3), dec.toFixed(3).replace('-', '−'), range.toFixed(6)]);
  }
  updateVoyager();
  setInterval(updateVoyager, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateVoyager(); });
})();

(() => {
  function showLinkedProject() {
    if (location.hash === '#quantum-type') { const project = document.getElementById('quantum-type'); if (project?.matches('details')) project.open = true; }
  }
  showLinkedProject();
  window.addEventListener('hashchange', showLinkedProject);
})();

(() => {
  const button = document.querySelector('.other-work-toggle');
  const archive = document.getElementById('archive');
  if (!button || !archive) return;
  const sync = () => button.setAttribute('aria-expanded', String(archive.open));
  button.addEventListener('click', () => { archive.open = !archive.open; sync(); });
  archive.addEventListener('toggle', sync);
  sync();
  button.hidden = false;
})();
