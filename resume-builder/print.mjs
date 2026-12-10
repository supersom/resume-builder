import {SECTIONS} from './model.mjs';

const make = (tag, className, text = '') => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

export function layout(draft, root) {
  root.replaceChildren();
  let page;
  function nextPage() {
    page = make('section', 'resume-page');
    root.append(page);
  }
  function fits() {
    const boundary = page.getBoundingClientRect().bottom - parseFloat(getComputedStyle(page).paddingBottom);
    return (page.lastElementChild?.getBoundingClientRect().bottom ?? 0) <= boundary + .3;
  }
  function put(nodes, continued, sectionId) {
    for (const node of nodes) node.dataset.resumeSection = sectionId;
    page.append(...nodes);
    if (fits()) return;
    let last = nodes.at(-1);
    nodes.forEach(node => node.remove());
    if (page.children.length) {
      nextPage();
      if (continued) page.append(make('p', 'resume-continued', continued + ' (continued)'));
    }
    page.append(...nodes);
    if (fits() || !last.classList.contains('resume-entry')) return;

    let remaining = last.textContent;
    while (remaining.length > 0) {
      let low = 1;
      let high = remaining.length;
      let best = 0;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        last.textContent = remaining.slice(0, mid).trimEnd();
        if (fits()) {
          best = mid;
          low = mid + 1;
        } else high = mid - 1;
      }
      if (best === 0 && page.children.length > 1) {
        last.remove();
      } else {
        if (!best) best = 1;
        const boundary = remaining.slice(0, best).search(/\s+\S*$/);
        if (best < remaining.length && boundary > 0) best = boundary;
        last.textContent = remaining.slice(0, best).trimEnd();
        remaining = remaining.slice(best).trimStart();
      }
      if (!remaining) return;
      nextPage();
      if (continued) page.append(make('p', 'resume-continued', continued + ' (continued)'));
      last = make('p', 'resume-entry');
      last.dataset.resumeSection = sectionId;
      page.append(last);
    }
  }

  nextPage();
  const head = make('header', 'resume-header');
  head.dataset.previewSection = 'header';
  if (draft.head.name) head.append(make('h1', 'resume-name', draft.head.name));
  if (draft.head.headline) head.append(make('p', 'resume-headline', draft.head.headline));
  if (draft.head.contact) head.append(make('p', 'resume-contact', draft.head.contact));
  if (head.children.length) page.append(head);

  let contentCount = 0;
  for (const section of SECTIONS) {
    const content = draft.sections[section.id] ?? [];
    if (!content.length) continue;
    contentCount++;
    const heading = make('h2', 'resume-section', section.label);
    heading.dataset.previewSection = section.id;
    if (section.id === 'experience') {
      content.forEach((role, index) => {
        const job = make('div', 'resume-job');
        job.append(make('p', 'resume-job-name', [role.title, role.employer].filter(Boolean).join('  •  ')));
        if (role.dates) job.append(make('p', 'resume-job-details', role.dates));
        const entry = item => make('p', 'resume-entry resume-bullet', item.text);
        const intro = index === 0 ? [heading, job] : [job];
        if (role.items[0]) intro.push(entry(role.items[0]));
        put(intro, index ? section.label : '', section.id);
        role.items.slice(1).forEach(item => put([entry(item)], role.employer || role.title || section.label, section.id));
      });
    } else {
      content.forEach((item, index) => {
        const list = ['projects', 'competencies', 'publications'].includes(section.id) ? ' resume-bullet' : '';
        const entry = make('p', 'resume-entry' + list, item.text);
        put(index === 0 ? [heading, entry] : [entry], index ? section.label : '', section.id);
      });
    }
  }
  if (!contentCount) page.append(make('p', 'resume-draft-note', 'Choose a section to add content to the preview.'));
  return root.children.length;
}

export function pageLimitAdvice(draft, root, limit) {
  const pages = [...root.children];
  const overflow = new Set(pages.slice(limit).flatMap(page => [...page.querySelectorAll('[data-resume-section]')]
    .map(node => node.dataset.resumeSection)));
  if (pages.length <= limit) return {overflow, cuts: []};

  // Try lower-priority sections first and keep the summary and work history available.
  const candidates = ['publications', 'projects', 'competencies', 'skills', 'education'].filter(id => draft.sections[id]?.length);
  const measure = make('div', 'measure-root');
  document.body.append(measure);
  const testCut = ids => {
    const sections = Object.fromEntries(Object.entries(draft.sections).filter(([id]) => !ids.includes(id)));
    if (!Object.values(sections).some(items => items.length)) return Infinity;
    return layout({...draft, sections}, measure);
  };
  try {
    const cuts = [];
    for (const id of candidates) {
      const count = testCut([id]);
      if (count <= limit) cuts.push({ids: [id], count});
      if (cuts.length === 2) break;
    }
    if (cuts.length) return {overflow, cuts};
    for (let end = 2; end <= candidates.length; end++) {
      const ids = candidates.slice(0, end);
      const count = testCut(ids);
      if (count <= limit) return {overflow, cuts: [{ids, count}]};
    }
    return {overflow, cuts: []};
  } finally {
    measure.remove();
  }
}

export function scalePreview(preview, root, limit) {
  const width = Math.max(1, preview.clientWidth);
  const zoom = Math.min(width / 816, 1);
  const stack = document.createDocumentFragment();
  for (const [index, page] of [...root.children].entries()) {
    const wrapper = make('div', 'page-wrap');
    wrapper.classList.toggle('over-limit', index >= limit);
    wrapper.style.width = `${816 * zoom}px`;
    wrapper.style.height = `${1056 * zoom}px`;
    wrapper.style.setProperty('--zoom', zoom);
    wrapper.append(page.cloneNode(true));
    stack.append(wrapper);
  }
  preview.replaceChildren(stack);
}
