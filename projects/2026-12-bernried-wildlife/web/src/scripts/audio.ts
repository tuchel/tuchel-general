// Species recordings. Nothing loads or plays until the visitor presses play.
let current: { audio: HTMLAudioElement; root: HTMLElement } | null = null;

export function initAudio(_reduced: boolean) {
  document.querySelectorAll<HTMLElement>('[data-audio]').forEach((root) => {
    if (root.dataset.ready) return; root.dataset.ready = '1';
    const btn = root.querySelector<HTMLButtonElement>('.play')!;
    const sono = root.querySelector<HTMLElement>('.sono')!;
    const track = root.querySelector<HTMLElement>('.track')!;
    const inked = root.querySelector<HTMLElement>('.inked')!;
    const head = root.querySelector<HTMLElement>('.head')!;
    const prog = root.querySelector<SVGCircleElement>('.prog')!;
    const now = root.querySelector<HTMLElement>('[data-now]')!;
    const duration = Number(root.dataset.duration) || 1;
    let audio: HTMLAudioElement | null = null; let raf = 0;

    const paint = () => {
      const t = audio ? audio.currentTime : 0; const d = audio && isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
      const f = Math.min(1, t / d);
      inked.style.clipPath = `inset(0 ${(100 - f * 100).toFixed(2)}% 0 0)`;
      head.style.left = `${(f * 100).toFixed(2)}%`;
      prog.setAttribute('stroke-dasharray', `${(f * 100).toFixed(1)} 100`);
      now.textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      sono.setAttribute('aria-valuenow', String(Math.round(t))); sono.setAttribute('aria-valuetext', `${Math.round(t)} seconds`);
      root.dataset.progress = f.toFixed(3);
    };
    const loop = () => { paint(); if (audio && !audio.paused) raf = requestAnimationFrame(loop); };
    const ensure = () => {
      if (audio) return audio;
      audio = new Audio(root.dataset.src!); audio.preload = 'auto';
      audio.addEventListener('play', () => { root.classList.add('is-playing', 'is-started'); btn.setAttribute('aria-label', btn.getAttribute('aria-label')!.replace(/^Play/, 'Pause')); cancelAnimationFrame(raf); loop(); });
      audio.addEventListener('pause', () => { root.classList.remove('is-playing'); btn.setAttribute('aria-label', btn.getAttribute('aria-label')!.replace(/^Pause/, 'Play')); paint(); });
      audio.addEventListener('ended', () => { audio!.currentTime = 0; root.classList.remove('is-started'); paint(); });
      audio.addEventListener('seeked', paint);
      return audio;
    };
    const toggle = () => {
      const a = ensure();
      if (a.paused) { if (current && current.audio !== a) current.audio.pause(); current = { audio: a, root }; document.dispatchEvent(new CustomEvent('voice:play')); a.play().catch(() => {}); } else a.pause();
    };
    const seek = (f: number) => { const a = ensure(); const d = isFinite(a.duration) && a.duration > 0 ? a.duration : duration; a.currentTime = Math.max(0, Math.min(d - 0.05, f * d)); root.classList.add('is-started'); paint(); };
    btn.addEventListener('click', toggle);
    track.addEventListener('click', (ev) => { const r = track.getBoundingClientRect(); seek((ev.clientX - r.left) / r.width); if (audio!.paused) toggle(); });
    sono.addEventListener('keydown', (ev) => {
      const a = ensure(); const d = isFinite(a.duration) && a.duration > 0 ? a.duration : duration;
      if (ev.key === 'ArrowRight') { seek((a.currentTime + 2) / d); ev.preventDefault(); }
      else if (ev.key === 'ArrowLeft') { seek((a.currentTime - 2) / d); ev.preventDefault(); }
      else if (ev.key === ' ' || ev.key === 'Enter') { toggle(); ev.preventDefault(); }
    });
  });
}
/** Silence whichever recording is playing (used when another source of sound takes over). */
export function stopVoices() { current?.audio.pause(); }
// Stop sound when the page turns.
document.addEventListener('astro:before-swap', () => { current?.audio.pause(); current = null; });
