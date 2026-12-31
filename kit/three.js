/* kit/three.js — достаёт three.js из vendor/three.js (он кладёт себя в window.THREE), если страница не подключила его сама. */
if (!globalThis.THREE) await new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = new URL('../vendor/three.js', import.meta.url).href; s.onload = ok; s.onerror = () => no(new Error('Не загрузился vendor/three.js')); document.head.append(s);
});
export const THREE = globalThis.THREE;
