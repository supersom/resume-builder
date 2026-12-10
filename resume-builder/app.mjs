import {
  SECTIONS, collectOptions, experienceOptions, importChanges, itemKey, newDraft,
  parseDocRef, parseGoogleDoc, roleKey, similarity, sourceTabs,
} from './model.mjs';
import {demoSource} from './demo.mjs';
import {layout, scalePreview} from './print.mjs';

const STORE = 'resume-builder/v1';
const SCOPE = 'https://www.googleapis.com/auth/documents.readonly';
const DEFAULT_DOC = '';
const workspace = document.querySelector('#workspace');
const dialog = document.querySelector('#dialog');
const printRoot = document.querySelector('#print-root');
const live = document.querySelector('#announce');
const demo = demoSource();
let toastTimer;
let state = {drafts: [], activeId: null, settings: {docRef: '', clientId: ''}, source: null};
try {
  const stored = localStorage.getItem(STORE);
  if (stored) state = JSON.parse(stored);
} catch {
  announce('Your saved workspace could not be opened. Refresh after checking browser storage.');
}

let selected = 'experience';
let token;
let gisReady;
let pendingSource;
let options;
let previewObserver;
let sourceRequest = 0;
const draft = () => state.drafts.find(item => item.id === state.activeId);
const source = () => {
  const sourceId = draft()?.sourceId;
  if (sourceId === 'demo') return demo;
  return state.source?.id === sourceId ? state.source : null;
};
const section = () => SECTIONS.find(entry => entry.id === selected);
const entries = () => draft().sections[selected] ?? [];
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
const safe = (strings, ...values) => strings.map((part, i) => part + (i < values.length ? escape(values[i]) : '')).join('');
const control = (label, action, css = '', index = '', role = '') => safe`<button type="button" class="${css}" data-action="${action}" data-index="${index}" data-role="${role}">${label}</button>`;

function announce(message) {
  const target = dialog.open ? dialog.querySelector('#dialog-feedback') ?? live : live;
  target.textContent = message;
  target.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { target.hidden = true; }, 4100);
}

function write() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    announce('Browser storage is full or unavailable. Keep this window open until you export your draft.');
  }
}

function changeDraft(message) {
  draft().updatedAt = new Date().toISOString();
  write();
  render();
  if (message) announce(message);
}

function origin(place) {
  if (!place) return '<span class="origin">Edited in this draft</span>';
  if (place.docId === 'demo') return safe`<span class="origin">${place.tabTitle}</span>`;
  return safe`<span class="origin"><a target="_blank" rel="noopener noreferrer" href="https://docs.google.com/document/d/${encodeURIComponent(place.docId)}/edit?tab=${encodeURIComponent(place.tabId)}">${place.tabTitle}</a></span>`;
}

function home() {
  const saved = [...state.drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const savedRows = saved.map(item => safe`<button type="button" class="saved-row" data-action="open-draft" data-id="${item.id}">${label(item)}<small>${item.sourceId === 'demo' ? 'Example draft' : item.base?.title || 'Composed from tabs'}</small></button>`).join('');
  workspace.innerHTML = `<div class="opening">
    <div class="opening-copy">
      <h1>Build your next resume</h1>
      <p>Import your Google Docs tabs, choose the experience that fits the role, and see what makes the cut on two pages.</p>
      <div class="actions">
        ${state.source ? control('New resume', 'new', 'primary') : control('Connect Google Docs', 'source', 'primary')}
        ${control('Try an example', 'demo')}
      </div>
      ${saved.length ? '<div class="saved-list"><h2>Your drafts</h2>' + savedRows + '</div>' : ''}
    </div>
    <div class="paper-sample" aria-hidden="true">
      <p class="sample-name">Alex Morgan</p>
      <p class="muted">AI Platform Architect</p>
      <h3 class="sample-section">Professional Experience</h3>
      <strong>Meridian Systems</strong>
      <p class="sample-bullet">Built a FastMCP server that let agents queue firmware validation jobs and retrieve test results.</p>
      <h3 class="sample-section">Technical Skills</h3>
      <p>Python, FastMCP, OpenTelemetry</p>
    </div>
  </div>`;
}

function label(item) {
  return [item.company, item.target].filter(Boolean).join(' · ') || 'Untitled resume';
}

function render() {
  previewObserver?.disconnect();
  const current = draft();
  if (!current) return home();
  const navigation = [{id: 'header', label: 'Contact header'}, ...SECTIONS].map(group => {
    const count = current.sections[group.id]?.length;
    return safe`<button type="button" data-action="section" data-id="${group.id}" aria-current="${group.id === selected}">${group.label}${count ? ' · ' + count : ''}</button>`;
  }).join('');
  const description = current.base ? 'Base tab · ' + current.base.title : 'Composed from tabs';
  workspace.innerHTML = `
    <div class="draftbar">
      <div>
        <button type="button" class="text-button" data-action="home">All drafts</button>
        ${safe`<h1>${label(current)}</h1><p class="muted">${description}${current.sourceId === 'demo' ? ' · Example' : ''}</p>`}
      </div>
      <div class="actions">${control('Draft details', 'details')}${current.exports?.length ? control('Export history', 'exports') : ''}${control('Export PDF', 'print', 'primary')}</div>
    </div>
    <div class="draft-grid">
      <nav class="outline" aria-label="Resume sections"><h2>Sections</h2>${navigation}</nav>
      <section class="editor" aria-label="Resume editor">${editor(current)}</section>
      <aside class="preview" aria-label="Resume preview">
        <div class="preview-toolbar"><h2>Print preview</h2><span id="page-status" class="page-status"></span></div>
        <div class="preview-frame" id="preview-frame"></div>
      </aside>
    </div>`;
  const count = layout(current, printRoot);
  const status = document.querySelector('#page-status');
  status.textContent = count + (count === 1 ? ' page' : ' pages') + (count > 2 ? ' · over 2 pages' : ' · 2-page target');
  status.classList.toggle('warning', count > 2);
  const frame = document.querySelector('#preview-frame');
  scalePreview(frame, printRoot);
  previewObserver = new ResizeObserver(() => scalePreview(frame, printRoot));
  previewObserver.observe(frame, {box: 'border-box'});
}

function editor(current) {
  if (selected === 'header') {
    return safe`<div class="editor-title"><h2>Contact header</h2></div>
    <form data-form="header" class="form-stack">
      <label>Name<input name="name" value="${current.head.name}"></label>
      <label>Professional headline<input name="headline" value="${current.head.headline}"></label>
      <label>Contact details<textarea name="contact">${current.head.contact}</textarea></label>
      <div class="actions"><button class="primary">Save header</button></div>
    </form>`;
  }
  const contents = entries();
  const experience = selected === 'experience';
  const action = experience ? control('Choose roles from tabs', 'roles', 'primary') :
    control(section().single && contents.length ? 'Compare summaries' : 'Choose from tabs', 'choose', 'primary');
  const contentsHTML = experience ? contents.map(roleCard).join('') : '<div class="standalone-items">' + contents.map((item, i) => itemRow(item, i, '', contents.length)).join('') + '</div>';
  return `<div class="editor-title">
      ${safe`<h2>${section().label}</h2>`}
      <div class="actions">${action}${control(experience ? 'New role' : 'Write your own', experience ? 'new-role' : 'new-item')}</div>
    </div>
    ${contents.length ? contentsHTML : '<p class="empty-state">Choose an option from the imported tabs or write your own.</p>'}`;
}

function roleCard(role, index) {
  const name = role.employer || role.title || 'Unlabeled role';
  const info = [role.employer ? role.title : '', role.dates].filter(Boolean).join(' · ');
  return `<article class="role">
    <div class="role-head">
      <div>${safe`<h3>${name}</h3><p class="muted">${info}</p>`}${origin(role.source)}</div>
      <div class="actions">
        ${control('Edit role', 'edit-role', 'small', '', index)}
        ${control('Remove role', 'remove-role', 'small danger', '', index)}
      </div>
    </div>
    ${role.items.map((item, itemIndex) => itemRow(item, itemIndex, index, role.items.length)).join('')}
    <div class="actions">${control('Add bullet from tabs', 'add', 'small', '', index)}${control('Write bullet', 'new-item', 'small', '', index)}</div>
  </article>`;
}

function itemRow(item, index, roleIndex, length) {
  const reorder = (label, action) => control(label, action, 'text-button small', index, roleIndex);
  return `<article class="item">
      ${safe`<p class="item-text">${item.text}</p>`}
      <div class="item-footer">${origin(item.source)}<div class="actions">
        ${(index > 0) ? reorder('Move up', 'up') : ''}
        ${(index < length - 1) ? reorder('Move down', 'down') : ''}
        ${selected !== 'summary' ? reorder('Compare', 'compare') : ''}
        ${reorder('Edit', 'edit-item')}${reorder('Remove', 'remove-item')}
      </div></div>
    </article>`;
}

function modal(title, content, footer = '') {
  dialog.innerHTML = `<div class="dialog-head">${safe`<h2 id="dialog-title">${title}</h2>`}${control('Close', 'close', 'small')}</div>
    <div class="dialog-content">${content}<p id="dialog-feedback" class="notice" role="status" hidden></p></div>${footer ? '<div class="dialog-foot actions">' + footer + '</div>' : ''}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('[autofocus]')?.focus();
}

function newForm(currentSource = state.source) {
  if (!currentSource) return sourceForm();
  const tabs = sourceTabs(currentSource);
  if (!tabs.length && currentSource.id !== 'demo') {
    announce('Select at least one usable tab in Google Docs import.');
    return openTabReview(currentSource, true);
  }
  const choices = tabs.map(tab => safe`<option value="${tab.id}">${'  '.repeat(tab.depth) + tab.title}</option>`).join('');
  modal('New resume', `<form id="new-form" data-form="new" data-source="${escape(currentSource.id)}" class="form-stack">
    <div class="form-grid">
      <label>Company<input name="company" placeholder="Company name" autofocus></label>
      <label>Target role<input name="target" placeholder="Role title"></label>
    </div>
    <label class="mode"><input type="radio" name="mode" value="base" checked> Start from a tab
      <small>Start with the tab’s content and swap or add material from other tabs.</small>
    </label>
    <label>Base tab<select name="base">${choices}</select></label>
    <label class="mode"><input type="radio" name="mode" value="compose"> Compose from tabs
      <small>Start with the contact header and choose what to include in each section.</small>
    </label>
  </form>`, '<button class="primary" form="new-form">Create draft</button>');
}

function sourceForm() {
  const settings = state.settings;
  const currentSource = state.source;
  const loaded = currentSource ? safe`<p class="notice">${currentSource.title} · ${sourceTabs(currentSource).length} tabs in use · imported ${new Date(currentSource.importedAt).toLocaleString()}</p>` : '';
  modal('Google Docs', `${loaded}
    <form id="source-form" data-form="source" class="form-stack">
      ${safe`<label>Resume document URL<input name="doc" value="${settings.docRef || DEFAULT_DOC}" required aria-describedby="doc-help">
        <small id="doc-help">Paste the Google Docs link or its document ID.</small></label>
        <label>Google OAuth Web client ID<input name="client" value="${settings.clientId}" required placeholder="123….apps.googleusercontent.com">
        <small>Use the client ID for http://localhost:8765 from the setup guide.</small></label>`}
      <p id="source-note" role="status" class="notice" hidden></p>
    </form>`, `<button id="source-submit" class="primary" form="source-form">${currentSource ? 'Refresh from Google Docs' : 'Connect and scan tabs'}</button>
    ${currentSource ? control('Review imported tabs', 'review-tabs') : ''}
    ${token ? control('Disconnect Google', 'disconnect') : ''}`);
  loadGoogle().catch(() => {});
}

function loadGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisReady) return gisReady;
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  gisReady = new Promise((resolve, reject) => {
    script.onload = () => {
      if (window.google?.accounts?.oauth2) resolve();
      else reject(new Error('Google sign-in did not load. Check your connection and try again.'));
    };
    script.onerror = () => reject(new Error('Google sign-in could not load. Check your connection and try again.'));
  }).catch(error => {
    gisReady = null;
    script.remove();
    throw error;
  });
  document.head.append(script);
  return gisReady;
}

function authorize(clientId) {
  if (token?.clientId === clientId && token.validUntil > Date.now()) return Promise.resolve(token.value);
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      include_granted_scopes: false,
      callback: response => {
        if (!response.access_token || response.error) {
          reject(new Error(response.error_description || 'Google did not grant read access. Check the OAuth consent setup and try again.'));
          return;
        }
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(response, SCOPE)) {
          reject(new Error('Allow the Google Docs read permission, then try again.'));
          return;
        }
        token = {value: response.access_token, clientId, validUntil: Date.now() + Number(response.expires_in || 0) * 1000 - 15000};
        resolve(token.value);
      },
      error_callback: response => reject(new Error(response.type === 'popup_failed_to_open'
        ? 'Your browser blocked the Google sign-in popup. Allow popups for this page and try again.'
        : 'Google sign-in was closed. Choose Connect again when you’re ready.')),
    });
    client.requestAccessToken({prompt: ''});
  });
}

function importStatus(message, error = false) {
  const note = dialog.querySelector('#source-note');
  if (!note) return;
  note.hidden = false;
  note.textContent = message;
  note.classList.toggle('warning', error);
}

async function scan(form) {
  const data = new FormData(form);
  const docRef = data.get('doc').trim();
  const id = parseDocRef(docRef);
  const clientId = data.get('client').trim();
  if (!id) return importStatus('Enter a Google Docs URL or document ID.', true);
  if (!/^[a-z0-9._-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
    return importStatus('Enter the Web application client ID ending in .apps.googleusercontent.com.', true);
  }
  if (!window.google?.accounts?.oauth2 && token?.clientId !== clientId) {
    importStatus('Loading Google sign-in…');
    try {
      await loadGoogle();
      importStatus('Google sign-in is ready. Choose Connect or Refresh again to open the consent window.');
    } catch (error) {
      importStatus(error.message, true);
    }
    return;
  }
  const request = ++sourceRequest;
  const startButton = dialog.querySelector('#source-submit');
  startButton.disabled = true;
  try {
    state.settings = {docRef, clientId};
    write();
    importStatus('Connecting to Google Docs…');
    const accessToken = await authorize(clientId);
    const url = new URL('https://docs.googleapis.com/v1/documents/' + encodeURIComponent(id));
    url.searchParams.set('includeTabsContent', 'true');
    const response = await fetch(url, {headers: {Authorization: 'Bearer ' + accessToken}});
    if (response.status === 401) {
      token = null;
      throw new Error('Google access expired. Choose Refresh again to reconnect.');
    }
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (error.error?.details?.some(detail => detail.reason === 'SERVICE_DISABLED')) {
        throw new Error('Enable the Google Docs API in the Cloud project that owns this client ID, then try again.');
      }
      if ([403, 404].includes(response.status)) throw new Error('Check the document link and confirm that the Google account you used can open it.');
      throw new Error('Google Docs could not return the document. Try refreshing again.');
    }
    const imported = parseGoogleDoc(await response.json(), id);
    if (!imported.tabs.length) throw new Error('Google Docs returned no tabs for this document.');
    if (request !== sourceRequest || !dialog.querySelector('#source-form')) return;
    const previous = state.source;
    if (previous?.id === id) {
      const known = new Set(previous.tabs.map(tab => tab.id));
      const enabled = new Set(previous.enabled);
      imported.enabled = imported.tabs.filter(tab => tab.usable && (known.has(tab.id) ? enabled.has(tab.id) : imported.enabled.includes(tab.id))).map(tab => tab.id);
    }
    pendingSource = imported;
    openTabReview(imported);
  } catch (error) {
    if (request === sourceRequest) importStatus(error.message || 'The import failed. Try again.', true);
  } finally {
    if (request === sourceRequest) startButton.disabled = false;
  }
}

function openTabReview(imported, saved = false) {
  if (saved) pendingSource = imported;
  const stats = importChanges(state.source, imported);
  const changes = !saved && state.source?.id === imported.id
    ? safe`<p class="notice">${stats.added} new · ${stats.changed} changed · ${stats.removed} removed. Existing drafts keep their selected wording.</p>`
    : '';
  const tree = imported.tabs.map(tab => {
    const summary = tab.usable ? Object.keys(tab.sections).length + ' recognized sections'
      : tab.rawCount ? 'No resume sections recognized' : 'Container or empty tab';
    return `<div class="tree-row" style="--depth:${tab.depth}">
      <label><input type="checkbox" name="tab" value="${escape(tab.id)}" ${imported.enabled.includes(tab.id) ? 'checked' : ''} ${tab.usable ? '' : 'disabled'}>
      ${escape(tab.title)}<small>${escape(summary)}</small></label>
      ${tab.warnings.map(message => safe`<small>${message}</small>`).join('')}
    </div>`;
  }).join('');
  modal('Review imported tabs', `
    ${safe`<p><strong>${imported.title}</strong> · ${imported.tabs.length} tabs</p>`}
    <p class="muted">Select the tabs to use as sources for your resumes.</p>
    ${changes}
    <form id="import-form" data-form="apply-import">${tree}</form>`,
  '<button class="primary" form="import-form">Save selected tabs</button>' + control('Back', 'source'));
}

function openOptions(roleIndex, index) {
  const role = roleIndex === null ? null : entries()[roleIndex];
  const existing = role?.items ?? entries();
  const current = index === null ? (selected === 'summary' ? existing[0] : null) : existing[index];
  const choices = collectOptions(source(), selected, role);
  if (current) choices.sort((a, b) => similarity(current.text, b.text) - similarity(current.text, a.text));
  options = {choices, roleIndex, index: index ?? (current && selected === 'summary' ? 0 : null), active: null, existing, current};
  const title = current ? 'Compare wording' : role ? 'Add a bullet from tabs' : 'Choose ' + section().label.toLowerCase();
  modal(title, `
    ${current ? '<div id="compare"></div>' : ''}
    <label>Search wording or source tab<input id="option-search" type="search" placeholder="Search options" autofocus></label>
    <div class="options" id="option-list"></div>`);
  renderChoices('');
  if (current) renderCompare();
}

function renderChoices(query) {
  const {choices, current, existing} = options;
  const normalized = query.trim().toLowerCase();
  const candidates = choices.map((item, index) => ({item, index})).filter(({item}) =>
    !normalized || item.text.toLowerCase().includes(normalized) || item.sources.some(place => place.tabTitle.toLowerCase().includes(normalized)));
  const list = dialog.querySelector('#option-list');
  if (!candidates.length) {
    list.innerHTML = '<p class="empty-state">No options found. Try another search or review your selected source tabs.</p>';
    return;
  }
  list.innerHTML = candidates.map(({item, index}) => {
    const exact = existing.some(entry => itemKey(entry) === itemKey(item) && entry.text === item.text);
    const action = current ? control('Compare', 'compare-choice', 'small', index)
      : !exact ? control('Add to draft', 'use-choice', 'small primary', index)
        : '<span class="origin">In draft</span>';
    return `<article class="option">${safe`<p class="option-text">${item.text}</p>`}
      <div class="item-footer"><div>${item.sources.map(origin).join(' · ')}</div>${action}</div></article>`;
  }).join('');
}

function renderCompare() {
  const {current, active, choices, existing} = options;
  const alternative = active === null ? null : choices[active];
  const exact = alternative && existing.some(item => item.text === alternative.text);
  const compare = dialog.querySelector('#compare');
  compare.innerHTML = `<div class="compare">
    <div><h3>In your draft</h3>${safe`<p class="compare-text">${current.text}</p>`}${origin(current.source)}</div>
    <div><h3>From source tabs</h3>${alternative
      ? safe`<p class="compare-text">${alternative.text}</p>` + alternative.sources.map(origin).join(' · ')
      : '<p class="muted">Choose a version below to compare.</p>'}</div>
    </div>
    ${alternative ? '<div class="actions">'
      + (current.text !== alternative.text ? control('Replace in draft', 'replace-choice', 'primary', active) : '<span class="origin">Same wording</span>')
      + (!section().single && !exact ? control('Add separately', 'use-choice', '', active) : '') + '</div>' : ''}`;
}

function chooseRoles() {
  const grouped = new Map();
  for (const role of experienceOptions(source())) {
    const key = roleKey(role) || 'Unlabeled role';
    const items = grouped.get(key) ?? [];
    items.push(role);
    grouped.set(key, items);
  }
  const choices = [...grouped.values()].flat();
  options = {roles: choices};
  if (!choices.length) return modal('Choose roles from tabs', '<p class="empty-state">No imported roles are available. Review your selected source tabs or add a role manually.</p>');
  let index = 0;
  const rows = [...grouped.values()].map(roles => {
    const first = roles[0];
    const variants = new Set(roles.map(role => [role.title, role.dates].join('|')));
    return `<details class="option" ${grouped.size < 8 ? 'open' : ''}>
      <summary>${escape(first.employer || first.title || 'Unlabeled role')} ${variants.size > 1 ? '<span class="origin">· check title and dates</span>' : ''}</summary>
      ${roles.map(role => `<div class="item">
        ${safe`<p>${[role.title, role.dates].filter(Boolean).join(' · ')} · ${role.items.length} bullets</p>`}
        <div class="item-footer">${origin(role.source)}<div class="actions">
          ${control('Add role only', 'use-role', 'small', index)}${control('Add role and bullets', 'use-role-full', 'small primary', index++)}
        </div></div></div>`).join('')}
    </details>`;
  }).join('');
  modal('Choose roles from tabs', '<p class="muted">Pick a source version for the role details. You can select bullets from other versions in the editor.</p>' + rows);
}

function editItem(roleIndex, index) {
  const role = roleIndex === null ? null : entries()[roleIndex];
  const items = role?.items ?? entries();
  const current = index === null ? null : items[index];
  modal(current ? 'Edit draft wording' : role ? 'Write a bullet' : 'Write your own',
    safe`<form id="edit-item" data-form="edit-item" data-role="${roleIndex}" data-index="${index}" class="form-stack">
      <label>Wording<textarea name="text" required autofocus>${current?.text}</textarea></label>
    </form>`, '<button class="primary" form="edit-item">Save wording</button>');
}

function editRole(index) {
  const role = index === null ? null : entries()[index];
  modal(role ? 'Edit role details' : 'Add a role', safe`<form id="edit-role" data-form="edit-role" data-role="${index}" class="form-stack">
      <label>Employer<input name="employer" value="${role?.employer}" required autofocus></label>
      <label>Job title<input name="title" value="${role?.title}" required></label>
      <label>Dates<input name="dates" value="${role?.dates}" placeholder="Jul 2023 – Present"></label>
    </form>`, '<button class="primary" form="edit-role">Save role</button>');
}

function details() {
  const current = draft();
  modal('Draft details', safe`<form id="draft-details" data-form="details" class="form-stack">
      <label>Company<input name="company" value="${current.company}" autofocus></label>
      <label>Target role<input name="target" value="${current.target}"></label>
    </form>`, '<button class="primary" form="draft-details">Save details</button>');
}

function exportHistory() {
  const history = draft().exports.toReversed();
  modal('Export history', '<p class="muted">These versions were captured when you opened the PDF print dialog.</p>'
    + history.map(record => safe`<button type="button" class="saved-row" data-action="open-export" data-id="${record.id}">${label(record.draft)}<small>${new Date(record.createdAt).toLocaleString()} · Open as a copy</small></button>`).join(''));
}

function itemsFor(roleIndex) {
  return roleIndex !== null ? entries()[roleIndex].items : (draft().sections[selected] ??= []);
}

const numberOrNull = raw => raw === '' || raw === undefined ? null : Number(raw);
const fields = (data, keys) => Object.fromEntries(keys.map(key => [key, data.get(key).trim()]));

document.addEventListener('change', event => {
  if (event.target.name === 'mode') {
    const select = event.target.form.elements.base;
    select.disabled = event.target.value === 'compose';
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'option-search') renderChoices(event.target.value);
});

dialog.addEventListener('close', () => { sourceRequest++; });

document.addEventListener('submit', event => {
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  const data = new FormData(form);
  if (form.dataset.form === 'source') return void scan(form);
  if (form.dataset.form === 'apply-import') {
    const enabled = data.getAll('tab');
    if (!enabled.length) return announce('Select at least one tab with a recognized resume section.');
    state.source = {...pendingSource, enabled};
    pendingSource = null;
    write();
    dialog.close();
    render();
    announce('Google Docs options are ready.');
    if (!draft()) newForm();
    return;
  }
  if (form.dataset.form === 'new') {
    const selectedSource = form.dataset.source === 'demo' ? demo : state.source;
    const base = data.get('mode') === 'base' ? sourceTabs(selectedSource).find(tab => tab.id === data.get('base')) : null;
    const next = newDraft(selectedSource, base, data.get('company'), data.get('target'));
    next.sourceId = selectedSource.id;
    state.drafts.push(next);
    state.activeId = next.id;
    selected = base ? 'experience' : 'summary';
    dialog.close();
    return changeDraft();
  }
  if (form.dataset.form === 'header') {
    draft().head = fields(data, ['name', 'headline', 'contact']);
    return changeDraft('Contact header saved.');
  }
  if (form.dataset.form === 'details') {
    Object.assign(draft(), fields(data, ['company', 'target']));
  }
  if (form.dataset.form === 'edit-item') {
    const text = data.get('text').trim();
    if (!text) return announce('Enter wording before saving.');
    const items = itemsFor(numberOrNull(form.dataset.role));
    const index = numberOrNull(form.dataset.index);
    if (index !== null && items[index].text !== text) items[index] = {text, editedFrom: items[index].source ?? items[index].editedFrom};
    if (index === null && section().single) items.splice(0, items.length, {text});
    else if (index === null) items.push({text});
  }
  if (form.dataset.form === 'edit-role') {
    const roleIndex = numberOrNull(form.dataset.role);
    const role = fields(data, ['employer', 'title', 'dates']);
    if (!role.employer || !role.title) return announce('Enter both employer and job title.');
    if (roleIndex === null) (draft().sections.experience ??= []).push({...role, items: []});
    else Object.assign(entries()[roleIndex], role);
  }
  dialog.close();
  changeDraft('Draft saved.');
});

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const {action, id} = button.dataset;
  const index = numberOrNull(button.dataset.index);
  const role = numberOrNull(button.dataset.role);
  switch (action) {
    case 'close': dialog.close(); break;
    case 'new': newForm(); break;
    case 'source': sourceForm(); break;
    case 'demo': newForm(demo); break;
    case 'details': details(); break;
    case 'exports': exportHistory(); break;
    case 'open-export': {
      const record = draft().exports.find(entry => entry.id === id);
      const copy = {...structuredClone(record.draft), id: crypto.randomUUID(), updatedAt: new Date().toISOString()};
      state.drafts.push(copy);
      state.activeId = copy.id;
      dialog.close();
      changeDraft('Saved export opened as a new draft.');
      break;
    }
    case 'review-tabs': openTabReview(state.source, true); break;
    case 'disconnect': {
      if (!token) break;
      const accessToken = token.value;
      token = null;
      window.google.accounts.oauth2.revoke(accessToken, result => {
        if (!result.successful) announce('Google did not confirm revocation. You can remove the app from your Google Account permissions.');
        else announce('Google disconnected.');
      });
      sourceForm();
      break;
    }
    case 'home':
      state.activeId = null;
      write();
      render();
      break;
    case 'open-draft':
      state.activeId = id;
      selected = 'experience';
      write();
      render();
      break;
    case 'section': {
      selected = id;
      render();
      const active = workspace.querySelector('.outline button[aria-current="true"]');
      active?.focus({preventScroll: true});
      const target = [...workspace.querySelectorAll('[data-preview-section]')].find(node => node.dataset.previewSection === id);
      if (target) {
        const preview = target.closest('.preview');
        const pages = preview.querySelectorAll('.page-wrap');
        const position = [...pages].indexOf(target.closest('.page-wrap'));
        if (position > 0 && target.getBoundingClientRect().top > window.innerHeight) target.scrollIntoView({block: 'nearest'});
      }
      break;
    }
    case 'choose': openOptions(null, null); break;
    case 'roles': chooseRoles(); break;
    case 'add': openOptions(role, null); break;
    case 'compare': openOptions(role, index); break;
    case 'compare-choice':
      options.active = index;
      renderCompare();
      dialog.querySelector('#compare').scrollIntoView({block: 'nearest'});
      break;
    case 'use-choice':
    case 'replace-choice': {
      const {text, source: place} = options.choices[index];
      const target = itemsFor(options.roleIndex);
      const item = {text, source: place};
      if (section().single) target.splice(0, target.length, item);
      else if (action === 'replace-choice') target.splice(options.index, 1, item);
      else target.push(item);
      dialog.close();
      changeDraft('Draft updated.');
      break;
    }
    case 'use-role':
    case 'use-role-full': {
      const candidate = structuredClone(options.roles[index]);
      if (entries().some(job => roleKey(job) && roleKey(job) === roleKey(candidate) && job.title === candidate.title && job.dates === candidate.dates)) {
        announce('This role is already in your draft. Add or replace bullets under the existing role.');
        break;
      }
      if (action === 'use-role') candidate.items = [];
      (draft().sections.experience ??= []).push(candidate);
      dialog.close();
      changeDraft('Role added.');
      break;
    }
    case 'new-item': editItem(role, null); break;
    case 'edit-item': editItem(role, index); break;
    case 'new-role': editRole(null); break;
    case 'edit-role': editRole(role); break;
    case 'remove-role':
      entries().splice(role, 1);
      changeDraft('Role removed.');
      break;
    case 'remove-item':
      itemsFor(role).splice(index, 1);
      changeDraft('Wording removed.');
      break;
    case 'up':
    case 'down': {
      const items = itemsFor(role);
      const next = action === 'up' ? index - 1 : index + 1;
      [items[index], items[next]] = [items[next], items[index]];
      changeDraft('Order updated.');
      break;
    }
    case 'print': {
      if (!Object.values(draft().sections).some(group => group.length)) return announce('Add resume content before exporting.');
      const current = draft();
      const {exports: history, ...snapshot} = current;
      current.exports = [...(history ?? []), {
        id: crypto.randomUUID(), createdAt: new Date().toISOString(), draft: structuredClone(snapshot),
      }];
      write();
      document.title = label(current) + ' - Resume';
      layout(current, printRoot);
      window.print();
      document.title = 'Resume Builder';
      render();
      break;
    }
  }
});

render();
