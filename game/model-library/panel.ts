import { metrics } from './catalog.ts';
import { studio } from './viewer.ts';

const paths = {
  cube: 'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12L3 7m9 5 9-5M7.5 4.5l9 5',
  search: 'M20 20l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M19 12H5m7-7-7 7 7 7',
  reset: 'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
  turn: 'M8 7c-8 2-8 8 1 10m6 0c9-2 9-8 0-10M6 13l4 4-5 2M12 3v9',
  adjust: 'M4 7h8m4 0h4M4 17h4m4 0h8M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  export: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  prev: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
};
const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
const ranges = [
  ['x', '宽度 X', 25, 200],
  ['y', '高度 Y', 25, 200],
  ['z', '深度 Z', 25, 200],
  ['light', '明度', 10, 200],
  ['roughness', '粗糙度增量', -100, 100],
  ['metalness', '金属度增量', -100, 100],
];
const defaults = { x: 100, y: 100, z: 100, tint: '#ffffff', light: 100, roughness: 0, metalness: 0 };
const storage = 'inch-away.model-library.v1';
function readSettings() {
  const saved = new Map();
  try {
    const data = JSON.parse(localStorage.getItem(storage) || '{}');
    for (const [key, values] of Object.entries<typeof defaults>(data)) {
      if (
        /^#[a-f\d]{6}$/i.test(values?.tint) &&
        ranges.every(([k, , min, max]) => Number.isFinite(values[k]) && values[k] >= min && values[k] <= max)
      )
        saved.set(key, values);
    }
  } catch {
    /* Local previews still work without persistent storage. */
  }
  return saved;
}
const amount = (n) => n.toLocaleString('zh-CN');
function options(select, rows) {
  select.replaceChildren(...rows.map(([value, text]) => new Option(text, value)));
}
function layout(dialog) {
  dialog.innerHTML = `
  <header><h2 id="library-heading">${icon('cube')}模型库 <small id="library-total"></small></h2>
    <button id="library-back">${icon('back')}返回驾驶</button></header>
  <aside class="library-shelf">
    <label class="model-search">${icon('search')}<input type="search" id="model-query" placeholder="搜索模型、路段或源码" aria-label="搜索模型"/></label>
    <div class="model-filters"><select id="model-segment" aria-label="按路段筛选"></select>
      <select id="model-category" aria-label="按类别筛选"></select></div>
    <div class="model-list" aria-label="模型列表"></div>
    <div class="no-models" hidden>没有匹配的模型<button>清空筛选</button></div>
  </aside>
  <main class="model-desk">
    <div class="model-heading"><div><small id="model-trail"></small><h3 id="model-title"></h3></div>
      <div class="model-step"><button aria-label="上一个模型">${icon('prev')}</button><span></span>
      <button aria-label="下一个模型">${icon('next')}</button></div>
    </div>
    <div class="model-stage">
      <canvas id="model-preview" aria-label="三维模型，拖动旋转、双指或滚轮缩放"></canvas>
      <div class="model-modes"><button data-mode="paint" aria-pressed="true">材质</button>
        <button data-mode="clay" aria-pressed="false">白模</button><button data-mode="wire" aria-pressed="false">线框</button></div>
      <div class="model-camera">
        <button id="model-spin" title="自动旋转" aria-label="自动旋转" aria-pressed="false">${icon('turn')}</button>
        <button id="model-home" title="重置视角" aria-label="重置视角">${icon('reset')}</button>
      </div>
      <div class="model-help">拖动旋转 · 滚轮或双指缩放 · 右键或双指平移</div>
      <p id="model-error" hidden>三维预览未能加载，请关闭模型库后重试。</p>
    </div>
    <footer>
      <div class="model-choice"><select id="model-version" aria-label="选择造型"></select>
        <select id="model-part" aria-label="选择部件"></select>
        <button id="model-edit" aria-expanded="false" aria-controls="model-editor">${icon('adjust')}调整</button>
      </div>
      <dl class="model-stats"></dl>
      <div class="model-source"><span>源码</span><code></code></div>
    </footer>
  </main>
  <section id="model-editor" hidden aria-label="调整模型">
    <div><h3>模型调整</h3><button aria-label="收起调整">${icon('close')}</button></div>
    <p id="edit-name"></p>
    ${ranges.map(([key, name, min, max]) => `<label>${name}<input type="range" name="${key}" min="${min}" max="${max}"><output></output></label>`).join('')}
    <label>叠加色<input type="color" name="tint"><output></output></label>
    <p id="model-save" role="status"></p>
    <div><button id="model-restore">恢复原值</button><button id="model-export">${icon('export')}导出参数</button></div>
  </section>`;
}

export function modelLibrary(models, itinerary, environment) {
  const segments = new Map([['00', '公共模型'], ...itinerary.list.map((s) => [s.id, s.title])]);
  const trigger = document.createElement('button');
  trigger.id = 'open-models';
  trigger.className = 'glass';
  trigger.title = '模型库 (B)';
  trigger.setAttribute('aria-label', '模型库');
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'models');
  trigger.innerHTML = icon('cube') + '<span>模型库</span>';
  const dialog = document.createElement('dialog');
  dialog.id = 'models';
  dialog.setAttribute('aria-labelledby', 'library-heading');
  document.body.append(dialog);
  const $ = (q) => dialog.querySelector(q);
  let viewer,
    selected = models[0],
    variant = 0,
    part = -1,
    parts,
    rows,
    draft,
    filtered,
    mode = 'paint';
  const settings = readSettings();
  const key = () => selected.id + '/' + variant;
  function editor(open) {
    $('#model-editor').hidden = !open;
    $('#model-edit').setAttribute('aria-expanded', open);
    dialog.classList.toggle('editing', open);
  }
  function adjust() {
    for (const input of dialog.querySelectorAll<HTMLInputElement>('#model-editor input')) {
      input.value = draft[input.name];
      input.nextElementSibling.textContent = input.value + (input.type === 'range' ? '%' : '');
    }
    viewer?.adjust(draft, mode);
  }
  function persist() {
    if (Object.keys(defaults).every((k) => draft[k] === defaults[k])) settings.delete(key());
    else settings.set(key(), { ...draft });
    rows.get(selected).classList.toggle(
      'adjusted',
      selected.versions.some((v, i) => settings.has(selected.id + '/' + i)),
    );
    try {
      localStorage.setItem(storage, JSON.stringify(Object.fromEntries(settings)));
      $('#model-save').textContent = settings.has(key()) ? '已存到本机 · 仅用于预览' : '已恢复原值';
    } catch {
      $('#model-save').textContent = '本机存储不可用，可导出参数保留调整';
    }
    adjust();
  }
  function showPart() {
    const chosen = part < 0 ? parts : [parts[part]];
    const { triangles, vertices, materials } = metrics(chosen);
    $('.model-stats').innerHTML = [
      ['三角面', triangles],
      ['顶点', vertices],
      ['材质', materials],
      ['实例', selected.versions[variant].count],
    ]
      .map(([title, value]) => '<div><dt>' + title + '</dt><dd>' + amount(value) + '</dd></div>')
      .join('');
    viewer?.select(chosen, selected.name === '黄色甲壳虫' || selected.name.includes('车身'));
    adjust();
  }
  function showVersion() {
    const version = selected.versions[variant];
    draft = { ...defaults, ...settings.get(key()) };
    $('#edit-name').textContent = selected.name + ' · ' + $('#model-version').selectedOptions[0].text;
    $('#model-save').textContent = settings.has(key())
      ? '已存到本机 · 仅用于预览'
      : '调整整款造型 · 仅本机预览';
    part = -1;
    try {
      parts = version.parts ?? version.generate();
      const select = $('#model-part');
      options(select, [
        [-1, '完整模型'],
        ...(parts.length === 1
          ? []
          : parts.map((p, i) => [
              i,
              (p.name || '部件') + ' ' + (i + 1) + ' · ' + amount(metrics([p]).triangles) + ' 面',
            ])),
      ]);
      select.disabled = parts.length <= 1;
      showPart();
      $('#model-error').hidden = Boolean(viewer);
    } catch (error) {
      $('#model-error').hidden = false;
      console.error('模型预览失败', selected.id, error);
    }
  }
  function select(model, index = 0, reveal = true) {
    rows.get(selected).removeAttribute('aria-current');
    selected = model;
    variant = index;
    const row = rows.get(model);
    row.setAttribute('aria-current', 'true');
    if (reveal) row.scrollIntoView({ block: 'nearest' });
    const n = filtered.indexOf(selected);
    $('.model-step span').textContent = n + 1 + ' / ' + filtered.length;
    $('#model-trail').textContent =
      (model.segment === '00' ? '' : model.segment + '  ') +
      segments.get(model.segment) +
      '  /  ' +
      model.category;
    $('#model-title').textContent = model.name;
    $('.model-source code').textContent = model.source;
    options(
      $('#model-version'),
      model.versions.map((v, i) => [
        i,
        (v.label || '造型') +
          (model.versions.length > 1 ? '  ' + (i + 1) + '/' + model.versions.length : '  1/1'),
      ]),
    );
    $('#model-version').value = String(variant);
    $('#model-version').disabled = model.versions.length === 1;
    showVersion();
  }
  function filter() {
    const query = $('#model-query').value.trim().toLowerCase().split(/\s+/);
    const segment = $('#model-segment').value,
      category = $('#model-category').value;
    filtered = models.filter((m) => {
      const haystack = [m.name, m.keywords, m.segment, segments.get(m.segment), m.source, m.category]
        .join(' ')
        .toLowerCase();
      return (
        (!segment || m.segment === segment) &&
        (!category || m.category === category) &&
        query.every((word) => haystack.includes(word))
      );
    });
    const list = $('.model-list');
    list.replaceChildren(...filtered.map((m) => rows.get(m)));
    list.scrollTop = 0;
    $('.no-models').hidden = Boolean(filtered.length);
    list.hidden = !filtered.length;
    $('.model-desk').classList.toggle('no-results', !filtered.length);
    $('#library-total').textContent = filtered.length + ' 项';
    viewer?.thumbnails(list.querySelectorAll('canvas'));
    for (const b of dialog.querySelectorAll<HTMLButtonElement>('.model-step button')) b.disabled = filtered.length < 2;
    if (filtered.length) {
      if (filtered.includes(selected)) select(selected, variant);
      else select(filtered[0]);
    } else {
      if ($('#model-spin').getAttribute('aria-pressed') === 'true') $('#model-spin').click();
      $('.model-step span').textContent = '0 / 0';
      editor(false);
    }
  }
  function step(delta) {
    if (filtered.length)
      select(filtered[(filtered.indexOf(selected) + delta + filtered.length) % filtered.length]);
  }
  function setup() {
    layout(dialog);
    options($('#model-segment'), [
      ['', '全部路段'],
      ...[...segments].map(([id, title]) => [id, (id === '00' ? '' : id + ' ') + title]),
    ]);
    options($('#model-category'), [
      ['', '全部类别'],
      ...[...new Set(models.map((m) => m.category))].map((c) => [c, c]),
    ]);
    rows = new Map(
      models.map((model) => {
        const button = document.createElement('button');
        button.dataset.model = model.id;
        button.innerHTML =
          '<canvas width="128" height="104" aria-hidden="true"></canvas><span><strong></strong><small></small></span><em></em>';
        button.querySelector<import('./viewer.ts').Thumbnail>('canvas').model = model;
        button.querySelector('strong').textContent = model.name;
        button.querySelector('small').textContent = segments.get(model.segment) + ' · ' + model.category;
        button.querySelector('em').textContent = model.versions.length > 1 ? '×' + model.versions.length : '';
        button.classList.toggle(
          'adjusted',
          model.versions.some((v, i) => settings.has(model.id + '/' + i)),
        );
        button.onclick = () => select(model, 0, false);
        return [model, button];
      }),
    );
    $('#model-query').oninput = $('#model-segment').onchange = $('#model-category').onchange = filter;
    $('.no-models button').onclick = () => {
      $('#model-query').value = $('#model-segment').value = $('#model-category').value = '';
      filter();
    };
    $('#library-back').onclick = () => dialog.close();
    $('.model-step button').onclick = () => step(-1);
    $('.model-step button:last-child').onclick = () => step(1);
    $('#model-version').onchange = (e) => {
      variant = Number(e.target.value);
      showVersion();
    };
    $('#model-part').onchange = (e) => {
      part = Number(e.target.value);
      showPart();
    };
    for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-mode]'))
      b.onclick = () => {
        mode = b.dataset.mode;
        for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-mode]')) btn.setAttribute('aria-pressed', String(btn === b));
        adjust();
      };
    $('#model-home').onclick = () => viewer?.reset();
    $('#model-spin').onclick = () => {
      const on = $('#model-spin').getAttribute('aria-pressed') !== 'true';
      $('#model-spin').setAttribute('aria-pressed', on);
      viewer?.spin(on);
    };
    $('#model-edit').onclick = () => editor($('#model-editor').hidden);
    $('#model-editor button').onclick = () => editor(false);
    $('#model-editor').oninput = ({ target }) => {
      draft[target.name] = target.type === 'color' ? target.value : Number(target.value);
      if (['light', 'roughness', 'metalness', 'tint'].includes(target.name) && mode !== 'paint')
        $('[data-mode="paint"]').click();
      persist();
    };
    $('#model-restore').onclick = () => {
      draft = { ...defaults };
      persist();
    };
    $('#model-export').onclick = () => {
      const json = JSON.stringify(
        {
          model: selected.id,
          source: selected.source,
          variant: variant + 1,
          label: selected.versions[variant].label,
          ...draft,
        },
        null,
        2,
      );
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      link.download = selected.segment + '-' + selected.name + '-' + (variant + 1) + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    };
    dialog.onkeydown = (e) => {
      e.stopPropagation();
      if (e.target instanceof Element && e.target.matches('input,select') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        step(e.code === 'ArrowLeft' ? -1 : 1);
      }
      if (e.code === 'KeyR') viewer?.reset();
      if (e.code === 'KeyB' && !e.repeat) dialog.close();
    };
    dialog.oncancel = (e) => {
      if (!$('#model-editor').hidden) {
        e.preventDefault();
        editor(false);
      }
    };
  }
  return {
    trigger,
    get open() {
      return dialog.open;
    },
    show() {
      trigger.click();
    },
    close() {
      dialog.close();
    },
    bind(pause, resume) {
      trigger.onclick = () => {
        if (dialog.open || document.querySelector('#segments[open]')) return;
        document.querySelector<HTMLElement>('#weather-toggle[aria-expanded=true]')?.click();
        if (!rows) setup();
        pause();
        dialog.showModal();
        try {
          viewer = studio($('#model-preview'), environment);
        } catch (error) {
          console.error(error);
        }
        filter();
      };
      dialog.onclose = () => {
        if (dialog.open) return;
        viewer?.dispose();
        viewer = null;
        parts = null;
        editor(false);
        $('#model-spin').setAttribute('aria-pressed', 'false');
        resume();
      };
      addEventListener('keydown', (e) => {
        if (e.code === 'KeyB' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !dialog.open)
          trigger.click();
      });
    },
  };
}
