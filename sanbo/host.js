// iPhone版の土台。オフラインで開き、新しい版が届いたら、手が空いた時に読み込み直す
window.HOST = 'pwa'; window.VER = 'd1422bb6';
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const had = !!navigator.serviceWorker.controller; let re = 0; navigator.serviceWorker.register('sw.js').then(r => { r.update(); document.addEventListener('visibilitychange', () => document.hidden || r.update().catch(() => { })) }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || re) return; const go = () => { if (document.getElementById('play')?.hidden !== false) { re = 1; location.reload() } else setTimeout(go, 4000) }; go() });
}
