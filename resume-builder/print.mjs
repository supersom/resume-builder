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
  function put(nodes, continued) {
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
      page.append(last);
    }
  }

  nextPage();
  const head = make('header', 'resume-header');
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
        put(intro, index ? section.label : '');
        role.items.slice(1).forEach(item => put([entry(item)], role.employer || role.title || section.label));
      });
    } else {
      content.forEach((item, index) => {
        const list = ['projects', 'competencies', 'publications'].includes(section.id) ? ' resume-bullet' : '';
        const entry = make('p', 'resume-entry' + list, item.text);
        put(index === 0 ? [heading, entry] : [entry], index ? section.label : '');
      });
    }
  }
  if (!contentCount) page.append(make('p', 'resume-draft-note', 'Choose a section to add content to the preview.'));
  return root.children.length;
}

export function scalePreview(preview, root) {
  const width = Math.max(1, preview.clientWidth);
  const zoom = Math.min(width / 816, 1);
  const stack = document.createDocumentFragment();
  for (const page of root.children) {
    const wrapper = make('div', 'page-wrap');
    wrapper.style.width = `${816 * zoom}px`;
    wrapper.style.height = `${1056 * zoom}px`;
    wrapper.style.setProperty('--zoom', zoom);
    wrapper.append(page.cloneNode(true));
    stack.append(wrapper);
  }
  preview.replaceChildren(stack);
}
