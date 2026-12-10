export const SECTIONS = [
  {id: 'summary', label: 'Professional Summary', single: true},
  {id: 'experience', label: 'Professional Experience'},
  {id: 'projects', label: 'Selected Projects'},
  {id: 'competencies', label: 'Core Competencies'},
  {id: 'skills', label: 'Technical Skills'},
  {id: 'education', label: 'Education'},
  {id: 'publications', label: 'Publications & Patents'},
];

const aliases = {
  summary: ['personal summary', 'executive summary', 'professional summary', 'career summary', 'summary', 'professional profile'],
  experience: ['professional experience', 'work experience', 'experience', 'employment history', 'career history'],
  projects: ['selected projects', 'personal projects', 'portfolio projects', 'technical projects', 'independent projects', 'side projects', 'open source projects', 'project portfolio', 'projects and portfolio', 'projects'],
  competencies: ['core competencies', 'competencies', 'areas of expertise', 'core expertise'],
  skills: ['technical skills', 'tech stack', 'tools & technologies', 'tools and technologies', 'technology stack', 'skills'],
  education: ['education', 'academic qualifications'],
  publications: ['publications', 'patents', 'publications & patents', 'publications and patents', 'patents and publications'],
  combined: ['core competencies & technical skills', 'core competencies and technical skills', 'competencies & skills'],
};

const headings = new Map(Object.entries(aliases).flatMap(([section, names]) => names.map(name => [name, section])));
const dates = /(?:\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(?:19\d{2}|20\d{2}|20XX)\s*[-–—]\s*(?:(?:[a-z]{3,9}\.?\s+)?(?:19\d{2}|20\d{2}|20XX)|present|current|now)\b/i;
const roleTitle = /\b(architect|engineer(?:ing)?|director|manager|scientist|developer|consultant|lead|head|researcher|intern|officer|founder|president)\b/i;
const skillGroup = /^(?:technical skills|languages|platforms|(?:AI(?:\s*&\s*ML)?|ML)\s*(?:&\s*Agentic|frameworks)|frameworks|libraries|systems\s*&\s*infra|infra|tools|cloud)\b/i;
const resumeHeader = /^(?:somdutta banerjee|alex morgan)\b/i;
const contactLine = /@|linkedin\.com|github\.com|(?:\+?\d[\d().\s-]{8,}\d)/;
const normal = text => text.toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const shortTitle = text => text.length < 100 && roleTitle.test(text) && !/[.!?]\s*$/.test(text) && !dates.test(text);
const clean = text => text.replace(/^\s*(?:[•●▪◦‣]\s*|-\s+)/, '').replace(/\v/g, '\n').trim();
const splitDash = text => text.split(/\s+(?:[•|—–]|-)\s+/);
const sectionHeading = text => headings.get(text.toLowerCase().replace(/\s*:\s*$/, '').replace(/\bopen-source\b/g, 'open source'));

export function parseDocRef(value) {
  const input = value.trim();
  if (/^[\w-]{15,}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.origin !== 'https://docs.google.com') return '';
    return url.pathname.match(/^\/document\/d\/([\w-]{15,})(?:\/|$)/)?.[1] ?? '';
  } catch {
    return '';
  }
}

function paragraphInfo(paragraph) {
  return {
    text: paragraph.elements?.map(element => element.textRun?.content ?? '').join('') ?? '',
    bullet: Boolean(paragraph.bullet),
    style: paragraph.paragraphStyle?.namedStyleType ?? '',
  };
}

function rows(content) {
  const result = [];
  for (const node of content ?? []) {
    if (node.paragraph) result.push(paragraphInfo(node.paragraph));
    for (const row of node.table?.tableRows ?? []) {
      const cells = row.tableCells?.map(cell => rows(cell.content).flatMap(line => line.cells ?? [line.text]).map(clean).filter(Boolean).join('\n')).filter(Boolean) ?? [];
      if (cells.length > 1) result.push({cells, text: cells.join('\n'), bullet: false, style: ''});
      else if (cells.length) result.push({text: cells[0], bullet: false, style: ''});
    }
    if (node.tableOfContents) result.push(...rows(node.tableOfContents.content));
  }
  return result;
}

function employmentHeader(line) {
  const text = clean(line.text);
  const date = text.match(dates)?.[0] ?? '';
  if (line.bullet || /^\s*(?:[•●▪◦‣]|-\s)/.test(line.text)) return null;
  if (line.cells?.length === 2 && date && shortTitle(line.cells[0])) {
    const [title, company] = line.cells;
    return {title: clean(title), employer: clean(company.replace(date, '').replace(/[•|–—\s]+$/, '')), dates: date};
  }
  if (!date) return null;
  const before = clean(text.slice(0, text.indexOf(date)).replace(/[•|–—\s]+$/, ''));
  const after = clean(text.slice(text.indexOf(date) + date.length).replace(/^[•|–—\s]+/, ''));
  if (!before || before.length > 165) return null;
  const parts = before.split('\n').map(clean).filter(Boolean);
  if (parts.length > 1 && shortTitle(parts[0])) {
    return {employer: parts.slice(1).join(' '), title: parts[0], dates: date};
  }
  const inlineParts = splitDash(before);
  const title = inlineParts.length > 1 && shortTitle(inlineParts[0]) ? inlineParts.shift() : '';
  return {title: title || (shortTitle(after) ? after : ''), employer: inlineParts.join(' • '), dates: date};
}

const companyNames = [
  [/\b(?:c\s*2\s*i|c2i)\b/i, 'c2i'],
  [/\batonarp\b/i, 'atonarp'],
  [/\b(?:e\s*-?\s*com(?:merce)?|ecom)\b.*\bstartup|\bstartup\b.*\b(?:e\s*-?\s*com(?:merce)?|ecom)\b/i, 'ecommerce startup'],
  [/\bpolycom\b/i, 'polycom'],
  [/\bmicrosoft\b/i, 'microsoft'],
];

export function roleKey(role) {
  const base = role.employer.split(/\s+(?:-\s*acq\.|\()|\(|,|\n/)[0].trim();
  // Match the resume's recurring employers across location and acquisition wording.
  return companyNames.find(([pattern]) => pattern.test(base))?.[1] || normal(base || role.title);
}

export function employerLabel(employer = '') {
  return employer.trim().split(/[\s,(•|]+/, 1)[0];
}

function makeTab(raw, meta, depth) {
  const {tabId: id, title} = raw.tabProperties ?? {};
  const lines = rows(raw.documentTab?.body?.content).filter(line => clean(line.text));
  const tab = {id, title: title ?? 'Untitled tab', depth, sections: {}, head: {}, warnings: [], rawCount: lines.length};
  const source = {docId: meta.id, tabId: id, tabTitle: tab.title};
  const entry = text => ({text, source});
  let current = sectionHeading(tab.title) === 'projects' && !lines.some(line => sectionHeading(clean(line.text))) ? 'projects' : '';
  let role;
  let defaultHeading = false;

  function addRole(next) {
    role = {...next, source, items: []};
    tab.sections.experience ??= [];
    tab.sections.experience.push(role);
  }

  for (const line of lines) {
    const value = clean(line.text);
    const heading = sectionHeading(value);
    if (heading) {
      current = heading;
      role = undefined;
      if (heading === 'combined') tab.warnings.push('Review the split between Core Competencies and Technical Skills.');
      continue;
    }
    if (!current) {
      if (contactLine.test(value)) tab.head.contact = [tab.head.contact, value.replace(/\n/g, '  •  ')].filter(Boolean).join('  •  ');
      else if (resumeHeader.test(value) || (!tab.head.name && lines.length > 2 && lines.some(p => contactLine.test(p.text)) && value.length <= 80 && !/[.!?]$/.test(value))) {
        const [name, ...headline] = value.split(/\s+(?:[•/|]|—)\s+|\n/);
        tab.head.name = name;
        tab.head.headline = headline.join(' • ');
      } else if (!tab.head.headline && tab.head.name && shortTitle(value)) tab.head.headline = value;
      else defaultHeading = true;
      continue;
    }
    if (current === 'experience') {
      const next = employmentHeader(line);
      if (next) {
        addRole(next);
      } else if (!line.bullet && !/^\s*[•●▪◦‣-]\s/.test(line.text) && shortTitle(value)) {
        if (role && !role.title && !role.items.length) role.title = value;
        else addRole({employer: '', title: value, dates: ''});
      } else {
        if (!role) addRole({employer: '', title: '', dates: ''});
        role.items.push(entry(value));
      }
      continue;
    }
    const section = current === 'combined' ? (skillGroup.test(value) ? 'skills' : 'competencies') : current;
    tab.sections[section] ??= [];
    tab.sections[section].push(entry(value));
  }

  if (defaultHeading && Object.keys(tab.sections).length) tab.warnings.push('Some text before the first recognized heading was skipped.');
  if (tab.sections.experience?.some(job => !job.employer || !job.title || !job.dates)) tab.warnings.push('Confirm the employer, job title, and dates for roles with missing details.');
  if (tab.sections.summary?.length > 1) tab.sections.summary = [entry(tab.sections.summary.map(item => item.text).join('\n\n'))];
  tab.usable = Object.values(tab.sections).some(group => group.length > 0);
  return tab;
}

export function parseGoogleDoc(doc, id) {
  const meta = {id, title: doc.title ?? 'Google Docs resume', revisionId: doc.revisionId ?? null, importedAt: new Date().toISOString()};
  const tabs = [];
  function visit(rawTabs, depth) {
    for (const raw of rawTabs) {
      if (raw.tabProperties?.tabId) tabs.push(makeTab(raw, meta, depth));
      visit(raw.childTabs ?? [], depth + 1);
    }
  }
  visit(doc.tabs ?? [], 0);
  if (!tabs.length && doc.body) visit([{tabProperties: {tabId: 't.0', title: doc.title}, documentTab: {body: doc.body}}], 0);
  const available = tabs.filter(tab => tab.usable && !/\b(?:old linkedin|archived|rev&remove)\b/i.test(tab.title));
  return {...meta, tabs, enabled: available.map(tab => tab.id)};
}

export function sourceTabs(source) {
  return source?.tabs.filter(tab => source.enabled.includes(tab.id)) ?? [];
}

export function importChanges(previous, next) {
  const oldTabs = new Map(previous?.id === next.id ? previous.tabs.map(tab => [tab.id, tab]) : []);
  const currentIds = new Set(next.tabs.map(tab => tab.id));
  const added = next.tabs.filter(tab => !oldTabs.has(tab.id)).length;
  const changed = next.tabs.filter(tab => oldTabs.has(tab.id) &&
    JSON.stringify(oldTabs.get(tab.id)) !== JSON.stringify(tab)).length;
  return {added, changed, removed: [...oldTabs.keys()].filter(id => !currentIds.has(id)).length};
}

export function newDraft(source, base, company, target) {
  const tabs = sourceTabs(source);
  // Contact fields may live in a different tab from the version used as a base.
  const head = Object.assign({}, ...tabs.toReversed().map(tab => tab.head), base?.head ?? {});
  return {
    id: crypto.randomUUID(), company: company.trim(), target: target.trim(),
    base: base ? {id: base.id, title: base.title, docId: source.id} : null,
    head, sections: structuredClone(base?.sections ?? {}), updatedAt: new Date().toISOString(),
  };
}

export function itemKey(item) {
  return normal(item.text);
}

export function experienceOptions(source, currentRole) {
  const included = sourceTabs(source);
  if (!currentRole) return included.flatMap(tab => tab.sections.experience ?? []);
  const key = roleKey(currentRole);
  const title = normal(currentRole.title);
  return included.flatMap(tab => (tab.sections.experience ?? []).filter(role => {
    if (roleKey(role) === key && key) return true;
    // Only use a title-only match when one imported variant lacks its employer.
    return (!role.employer || !currentRole.employer) && title && normal(role.title) === title;
  }));
}

export function collectOptions(source, section, role, draftRoles = []) {
  if (section === 'experience') {
    const options = groupOptions(experienceEntries(experienceOptions(source, role)));
    const allSources = role ? groupOptions(experienceEntries(experienceOptions(source))) : options;
    return [...options].map(([key, item]) => annotateBullet({...item, sources: allSources.get(key).sources}));
  }
  const tabs = sourceTabs(source);
  const raw = section === 'headline' ? tabs.filter(tab => tab.head.headline).map(tab => ({
    text: tab.head.headline, source: {docId: source.id, tabId: tab.id, tabTitle: tab.title},
  })) : tabs.flatMap(tab => tab.sections[section] ?? []);
  const options = [...groupOptions(raw).values()];
  if (section === 'projects') {
    const experience = groupOptions([
      ...experienceEntries(experienceOptions(source)), ...experienceEntries(draftRoles, true),
    ]);
    options.push(...[...experience.values()].map(annotateBullet));
  }
  return options;
}

function experienceEntries(roles, fromDraft = false) {
  return roles.flatMap(role => role.items.flatMap(item => {
    const sources = fromDraft ? item.sources ?? [item.source] : [item.source ?? role.source];
    return sources.map(place => ({text: item.text, kind: 'experience', source: {
      ...place,
      employer: place?.employer ?? role.employer,
      roleTitle: place?.roleTitle ?? role.title,
      roleDates: place?.roleDates ?? role.dates,
    }}));
  }));
}

function groupOptions(raw) {
  const options = new Map();
  for (const item of raw) {
    const key = item.text.replace(/\s+/g, ' ').trim();
    const known = options.get(key);
    if (!known) options.set(key, {...item, sources: [item.source]});
    else if (!known.sources.some(place => sameOccurrence(place, item.source))) known.sources.push(item.source);
  }
  return options;
}

function sameOccurrence(a, b) {
  return a.docId === b.docId && a.tabId === b.tabId && a.employer === b.employer
    && a.roleTitle === b.roleTitle && a.roleDates === b.roleDates;
}

const topics = [
  ['MCP', /\b(?:mcp|fastmcp|model context protocol)\b/i],
  ['RAG', /\b(?:rag|retrieval.augmented)\b/i],
  ['Observability', /\b(?:observability|tracing|telemetry|monitoring|opentelemetry)\b/i],
  ['Evaluation', /\b(?:evals?|evaluation|benchmark(?:s|ing)?|relevance judgments)\b/i],
  ['Inference', /\b(?:inference|inferencing|model serving|vllm|triton|sglang)\b/i],
  ['Firmware', /\b(?:firmware|embedded|soc|cortex|bring-up|bootloader)\b/i],
  ['Agent orchestration', /\b(?:multi.agent|agentic|orchestrat\w+|tool calls?)\b/i],
  ['AI agents', /\b(?:agents?|assistants?|langgraph|coding agent)\b/i],
  ['Search', /\b(?:search|ranking|retriev\w+|rerank\w+|embeddings)\b/i],
  ['ML platforms', /\b(?:machine learning|ml platform|mlops|model training|ml pipelines|pytorch)\b/i],
  ['Governance', /\b(?:governan\w+|regulat\w+|guardrails?|human review|review gates?)\b/i],
  ['Cloud infrastructure', /\b(?:aws|azure|gcp|cloud|kubernetes|docker|terraform)\b/i],
  ['Data pipelines', /\b(?:ingestion|etl|pipelines?|kafka|airflow)\b/i],
  ['APIs', /\b(?:apis?|fastapi|grpc|rest)\b/i],
  ['Leadership', /\b(?:hiring|mentor\w+|leadership|direct reports|team of|led a|stakeholders)\b/i],
  ['Delivery', /\b(?:roadmap|milestones?|rollout|delivery|release planning)\b/i],
  ['Testing', /\b(?:testing|tests?|validation|verification|simulators?)\b/i],
  ['Performance', /\b(?:latency|throughput|performance|optimiz\w+|qps|p95|p99)\b/i],
];

const commonWords = new Set('about across after also and are based before being built create created delivered designed developed driven drove for from has have helped implemented improved including into its led maintained managed more one our over responsible shipped supported team teams than that the their them these they this through using used was were when where which while with work worked would your'.split(' '));
const keywordKey = label => label.toLowerCase().replace(/^([a-z]{3,}[^sui])s$/, '$1');

export function topicTags(text) {
  return bulletKeywords(text, 2);
}

function bulletKeywords(text, count = 8) {
  const recognized = topics.filter(([, pattern]) => pattern.test(text));
  const labels = new Map(recognized.slice(0, count).map(([label]) => [keywordKey(label), label]));
  const terms = text.match(/\p{L}[\p{L}\p{N}+#.-]*/gu) ?? [];
  for (const term of terms) {
    if (labels.size === count) break;
    const label = term.replace(/[.-]+$/, '');
    const key = keywordKey(label);
    if (key.length < 3 || commonWords.has(key) || labels.has(key)) continue;
    if (recognized.some(([, pattern]) => pattern.test(label))) continue;
    labels.set(key, label);
  }
  return [...labels.values()];
}

function annotateBullet(item) {
  const keywords = bulletKeywords(item.text);
  return {...item, keywords, tags: keywords.slice(0, 2)};
}

function sharedKeywordGroups(rows, size) {
  const groups = new Map();
  for (const row of rows) {
    const words = row.item.keywords;
    const add = labels => {
      const key = JSON.stringify(labels.map(keywordKey).sort());
      if (!groups.has(key)) groups.set(key, {label: labels.join(' · '), rows: []});
      groups.get(key).rows.push(row);
    };
    for (let i = 0; i < words.length; i++) {
      for (let j = i + 1; j < words.length; j++) {
        if (size === 2) add([words[i], words[j]]);
        else for (let k = j + 1; k < words.length; k++) add([words[i], words[j], words[k]]);
      }
    }
  }
  return [...groups.values()].filter(group => group.rows.length > 1).sort((a, b) => b.rows.length - a.rows.length);
}

export function groupBullets(choices) {
  const remaining = new Set(choices);
  const groups = [];
  for (const size of [3, 2]) {
    for (const group of sharedKeywordGroups(remaining, size)) {
      const rows = group.rows.filter(row => remaining.has(row));
      if (rows.length < 2) continue;
      groups.push({label: group.label, rows});
      for (const row of rows) remaining.delete(row);
    }
  }
  const employers = new Map();
  for (const row of remaining) {
    const employer = row.item.source?.employer ?? '';
    const key = roleKey({employer, title: ''});
    if (!employers.has(key)) employers.set(key, {label: employerLabel(employer) || 'Employer unspecified', rows: []});
    employers.get(key).rows.push(row);
  }
  return [...groups, ...employers.values()];
}

export function similarity(first, second) {
  const words = new Set(normal(first).split(' ').filter(w => w.length > 3));
  const other = new Set(normal(second).split(' ').filter(w => w.length > 3));
  const shared = [...words].filter(w => other.has(w)).length;
  return shared / (words.size + other.size - shared || 1);
}
