import { itinerary } from './segments.ts';

// Only the continuous edition mounts this control. The build inlines the
// small in-game stills so the chooser also works offline.
export function segmentMenu(reviewRoad = null, library = null) {
  const trigger = document.createElement('button');
  trigger.id = 'choose-segment';
  trigger.className = 'glass';
  trigger.title = '选择路段 (L)';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'segments');
  trigger.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/>
      <path d="M7.5 18H17a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9.5"/>
    </svg>选段<span></span>`;
  const label = trigger.querySelector('span');
  const hud = document.querySelector('#hud');
  if (library) {
    const tools = document.createElement('div');
    tools.id = 'journey-tools';
    tools.append(trigger, library.trigger);
    hud.prepend(tools);
  } else hud.prepend(trigger);
  const dialog = document.createElement('dialog');
  dialog.id = 'segments';
  dialog.setAttribute('aria-labelledby', 'segment-heading');
  dialog.setAttribute('aria-describedby', 'segment-note');
  dialog.innerHTML = `
    <header>
      <h2 id="segment-heading">选择路段</h2>
      <button aria-label="关闭，留在原地" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <p id="segment-note">驶入金色传送门前往下一程，倒车穿门可返回。</p>
    <div class="segment-scroll">
      <div class="segment-list"></div>
      <section class="portal-list" aria-label="直达传送门">
        <h3>直达传送门</h3>
      </section>
    </div>`;
  document.body.append(dialog);
  const list = dialog.querySelector('.segment-list');
  const buttons = new Map();
  const lookouts = new Map();
  if (reviewRoad) {
    dialog.querySelector('#segment-note').textContent = '选一个地点停车看山石，拖动画面可以环顾四周。';
    const section = document.createElement('section');
    section.className = 'portal-list';
    section.innerHTML = '<h3>山石审样</h3>';
    list.before(section);
    for (const [s, name] of [
      [49, '桥边溪石'],
      [677, '风机山脊'],
      [1001, '雪口层岩'],
      [1269, '红枫岩壁'],
      [1344, '云瀑远山'],
      [1456, '林下溪谷'],
    ] as const) {
      const button = document.createElement('button');
      const hash = '#rock-' + s;
      const pose = { x: reviewRoad.lane(-s), z: -s, yaw: reviewRoad.yaw(-s) };
      lookouts.set(hash, pose);
      button.textContent = name;
      button.dataset.rock = String(s);
      section.append(button);
    }
  }
  let current;
  function update(z) {
    const segment = itinerary.at(z);
    if (segment === current) return;
    buttons.get(current)?.removeAttribute('aria-current');
    current = segment;
    label.textContent = segment.id + '  ' + segment.title;
    buttons.get(segment).setAttribute('aria-current', 'step');
  }

  function bind({ pause, resume, select }) {
    library?.bind(pause, resume);
    function depart(hash, pose) {
      // Only an explicit menu choice changes the URL.
      try {
        history.replaceState(history.state, '', hash);
      } catch {
        // Some local-file viewers disallow history writes.
      }
      select(pose);
      dialog.close();
    }
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-rock]')) {
      const hash = '#rock-' + button.dataset.rock;
      button.onclick = () => depart(hash, lookouts.get(hash));
    }
    const shortcuts = dialog.querySelector<HTMLElement>('.segment-list + .portal-list');
    shortcuts.hidden = !itinerary.portals.size;
    for (const segment of itinerary.list) {
      const { id, title, from, to } = segment;
      const item = document.createElement('button');
      item.dataset.segment = id;
      item.innerHTML = `
        <img alt="" loading="lazy" decoding="async"/>
        <span><strong></strong><small></small></span>
        <em>当前</em>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
      item.querySelector('img').src = __JOURNEY_VIEWS__[id];
      item.querySelector('strong').textContent = id + '  ' + title;
      item.querySelector('small').textContent = from + ' → ' + to;
      item.onclick = () => depart(segment.hash, segment.start);
      const hash = '#portal-' + id;
      const approach = itinerary.portals.get(hash);
      if (approach) {
        const button = document.createElement('button');
        button.dataset.portal = id;
        button.setAttribute('aria-label', '直达' + to + '传送门');
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 21a9 10 0 1 1 12 0M8 18a6 7 0 1 1 8 0"/>
          <path d="M12 8v6m-3-3h6"/>
        </svg>`;
        button.append(to);
        button.onclick = () => depart(hash, approach);
        shortcuts.append(button);
      }
      list.append(item);
      buttons.set(segment, item);
    }
    trigger.onclick = () => {
      pause();
      dialog.showModal();
      if (reviewRoad) dialog.querySelector('.segment-scroll').scrollTop = 0;
      else buttons.get(current).scrollIntoView({ block: 'nearest' });
    };
    dialog.querySelector<HTMLButtonElement>('header button').onclick = () => dialog.close();
    dialog.onclick = (event) => {
      if (event.target !== dialog) return;
      const { left, top, right, bottom } = dialog.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (x < left || x > right || y < top || y > bottom) dialog.close();
    };
    dialog.onclose = resume;
  }
  return {
    lookouts,
    bind,
    update,
    get open() {
      return dialog.open || Boolean(library?.open);
    },
    toggle() {
      if (library?.open) library.close();
      else if (dialog.open) dialog.close();
      else trigger.click();
    },
  };
}
