/**
 * TEMPORARY, preprod demo only: finds what freezes the phone menu in the iPhone
 * home-screen app. Opens the menu with one suspect switched off at a time and
 * measures the longest stall. Not for master.
 */
const OFF = {
    chip: '.glide::after,.segmented::before{display:none!important}.glide-active,.segment-active{anchor-name:none!important}',
    lock: 'body{overflow:visible!important}',
    blur: '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
    slide: '.z-60{transform:none!important}',
    transitions: '*,*::before,*::after{transition:none!important}',
    height: 'html,body,#root{min-height:0!important}',
};
const VARIANTS: [string, string][] = [
    ['как есть', ''],
    ['без метки на вкладке', OFF.chip],
    ['без запрета прокрутки', OFF.lock],
    ['без размытия', OFF.blur],
    ['без выезда меню', OFF.slide],
    ['без переходов', OFF.transitions],
    ['без высоты страницы', OFF.height],
    ['меню пустое', '.z-60>*{display:none!important}'],
    ['страница скрыта', 'main{visibility:hidden!important}'],
    ['без всего', Object.values(OFF).join('')],
    ['как есть ещё раз', ''],
];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function menuProbe() {
    const css = document.head.appendChild(document.createElement('style'));
    const box = document.body.appendChild(document.createElement('div'));
    box.style.cssText = 'position:fixed;z-index:999;left:8px;top:calc(env(safe-area-inset-top,0px) + 4px);max-width:78vw;font:600 12px/1.35 system-ui;color:#fff;background:#312e81;border-radius:10px;padding:6px 8px;white-space:pre-wrap';
    const start = box.appendChild(document.createElement('button'));
    const pick = box.appendChild(document.createElement('button'));
    const text = box.appendChild(document.createElement('div'));
    for (const b of [start, pick]) b.style.cssText = 'padding:6px 10px;margin:0 6px 4px 0;border-radius:8px;background:#fff;color:#312e81;font-weight:700';
    start.textContent = 'Тест';
    let manual = 0;
    let running = false;
    const label = () => (pick.textContent = `Вручную: ${VARIANTS[manual][0]}`);
    label();

    // Longest gap between frames and between timers since the last reset.
    let frame = performance.now();
    let timer = frame;
    let maxFrame = 0;
    let maxTimer = 0;
    const reset = () => {
        frame = timer = performance.now();
        maxFrame = maxTimer = 0;
    };
    const tick = () => {
        const now = performance.now();
        const gap = now - frame;
        maxFrame = Math.max(maxFrame, gap);
        frame = now;
        // By hand: keep a list of every stall.
        if (gap > 400 && !running && document.visibilityState === 'visible') text.textContent = `${VARIANTS[manual][0]}: экран стоял ${Math.round(gap)} мс\n${text.textContent ?? ''}`.slice(0, 500);
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setInterval(() => {
        const now = performance.now();
        maxTimer = Math.max(maxTimer, now - timer);
        timer = now;
    }, 20);
    document.addEventListener('visibilitychange', reset);

    pick.onclick = () => {
        manual = (manual + 1) % VARIANTS.length;
        css.textContent = VARIANTS[manual][1];
        label();
    };
    start.onclick = async () => {
        if (running) return;
        running = true;
        const more = () => document.querySelector<HTMLButtonElement>('nav.fixed button[aria-expanded]');
        const lines: string[] = [];
        for (const [name, off] of VARIANTS) {
            css.textContent = off;
            text.textContent = `${lines.join('\n')}\n… ${name}`;
            await wait(500);
            reset();
            const began = performance.now();
            more()?.click();
            await wait(900);
            await Promise.race([new Promise((r) => requestAnimationFrame(r)), wait(9000)]);
            const took = Math.round(performance.now() - began);
            const now = performance.now();
            lines.push(`${name}: ${Math.round(Math.max(maxFrame, now - frame))} / ${Math.round(maxTimer)} / ${took}`);
            if (more()?.getAttribute('aria-expanded') === 'true') more()?.click();
            await wait(600);
        }
        css.textContent = VARIANTS[manual][1];
        const app = matchMedia('(display-mode: standalone)').matches ? 'приложение' : 'вкладка';
        text.textContent = `Готово (${app}, ${innerWidth}×${innerHeight})\nкадры / таймер / всего, мс\n${lines.join('\n')}`;
        running = false;
    };
}
