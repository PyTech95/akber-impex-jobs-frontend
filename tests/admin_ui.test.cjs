/* Virtual-DOM regression tests. No server, browser, real accounts or network. */
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '../dist/admin.html'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, '../dist/admin.js'), 'utf8');
const stamp = '2026-12-03T10:00:00Z';
const admin = {id: 'admin-1', name: 'QA Administrator', email: 'admin@example.test', role: 'admin', preferred_language: 'en', active: true, created_at: stamp};
const clone = value => JSON.parse(JSON.stringify(value));
function exportSnapshot(ui, name) {
  const directory = process.env.QA_SNAPSHOT_DIR;
  if (!directory) return;
  fs.mkdirSync(directory, {recursive: true});
  const document = ui.document.documentElement.cloneNode(true);
  document.querySelectorAll('script').forEach(node => node.remove());
  document.querySelectorAll('input').forEach(input => {
    input.setAttribute('value', input.type === 'password' ? '' : input.value);
    if (input.type === 'checkbox') { if (input.checked) input.setAttribute('checked', ''); else input.removeAttribute('checked'); }
  });
  const sourceSelects = ui.document.querySelectorAll('select');
  document.querySelectorAll('select').forEach((select, index) => {
    select.querySelectorAll('option').forEach((option, optionIndex) => {
      if (sourceSelects[index].options[optionIndex].selected) option.setAttribute('selected', '');
      else option.removeAttribute('selected');
    });
  });
  document.querySelectorAll('img[src^="/api/files/"]').forEach(image => { image.parentElement.textContent = 'QA'; });
  document.querySelectorAll('a[href^="/api/files/"]').forEach(link => link.setAttribute('href', '#'));
  const textNodes = ui.document.createTreeWalker(document, ui.window.NodeFilter.SHOW_TEXT);
  while (textNodes.nextNode()) textNodes.currentNode.textContent = textNodes.currentNode.textContent.replace(' <img src=x onerror=alert(1)>', '');
  const previewStyle = ui.document.createElement('link'); previewStyle.rel = 'stylesheet'; previewStyle.href = './admin-qa-fixtures.css'; document.querySelector('head').append(previewStyle);
  fs.writeFileSync(path.join(directory, 'admin-' + name + '.html'), '<!doctype html>\n' + document.outerHTML + '\n');
  fs.writeFileSync(path.join(directory, 'admin-qa-fixtures.css'), '/* Synthetic static QA only; not used by the application. */\nbody:has(dialog[open]):after{content:"";position:fixed;inset:0;background:#102e2666;z-index:80}dialog[open]{position:fixed;top:24px;left:50%;right:auto;bottom:auto;transform:translateX(-50%);margin:0;z-index:81}dialog:not([open]){display:none}\n');
}
const pageResult = (items, search) => {
  const current = Number(search.get('page') || 1);
  const size = Number(search.get('page_size') || 20);
  return {items: items.slice((current - 1) * size, current * size), total: items.length, page: current, page_size: size};
};

function fixtures(empty = false) {
  const file = {id: 'resume-1', kind: 'resume', filename: 'Synthetic résumé.pdf', mime_type: 'application/pdf', size: 2048, url: 'https://untrusted.invalid/ignored'};
  const photo = {id: 'photo-1', kind: 'photo', filename: 'Synthetic photo.png', mime_type: 'image/png', size: 1024, url: 'https://untrusted.invalid/ignored'};
  const candidate = {id: 'candidate-1', user_id: 'candidate-user-1', name: 'QA Candidate <img src=x onerror=alert(1)>', email: 'candidate@example.test', phone: '+7 000 000 0000', city: 'Москва', headline: 'Synthetic candidate', experience: 'Synthetic experience', skills: 'Recruitment, communication', preferred_language: 'ru', resume: file, photo, admin_notes: 'Private candidate note', active: true, created_at: stamp, updated_at: stamp};
  const job = {id: 'job-1', slug: 'qa-consultant', title_ru: 'Консультант QA', title_en: 'QA consultant', description_ru: 'Тестовая вакансия для проверки интерфейса.', description_en: 'Synthetic vacancy used only for interface verification.', requirements_ru: 'Опыт подбора персонала', requirements_en: 'Recruitment experience', city: 'Москва', city_slug: 'moskva', country_code: 'RU', category: 'administration', employment_type: 'full_time', remote_mode: 'hybrid', salary_min: 60000, salary_max: 80000, currency: 'RUB', status: 'published', applications_count: 1, valid_until: null, created_at: stamp, updated_at: stamp};
  const application = {id: 'application-1', candidate_id: candidate.id, job_id: job.id, job_title_ru: job.title_ru, job_title_en: job.title_en, job_city: job.city, status: 'new', message: 'Synthetic application message', resume: {...file, id: 'snapshot-resume-1'}, photo, candidate: clone(candidate), admin_notes: '', created_at: stamp, updated_at: stamp};
  const enquiry = {id: 'enquiry-1', type: 'employer', name: 'QA Employer', company: 'Example company', email: 'employer@example.test', phone: '', role: 'Recruiter', city: 'Москва', message: 'Synthetic employer enquiry for interface tests.', status: 'new', admin_notes: '', created_at: stamp};
  return {
    jobs: empty ? [] : [job], candidates: empty ? [] : [candidate], applications: empty ? [] : [application], enquiries: empty ? [] : [enquiry],
    audit: empty ? [] : [{id: 'audit-1', action: 'job.created', entity_type: 'job', entity_id: job.id, actor_name: admin.name, created_at: stamp}],
    company: {name: 'AKBER IMPEX', city: 'Москва', contact_email: '', contact_phone: '', website_url: '', privacy_email: ''}
  };
}

async function until(predicate, message = 'Expected interface state did not appear') {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.ok(predicate(), message);
}

async function openUI(options = {}) {
  const failures = [];
  const console = new VirtualConsole();
  console.on('jsdomError', error => failures.push(error.message));
  const dom = new JSDOM(html, {url: 'https://admin-qa.example.test/admin#overview', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: console});
  const {window} = dom;
  const document = window.document;
  document.cookie = 'akber_language=' + (options.lang || 'en') + '; Path=/';
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.addEventListener('error', event => failures.push(event.error?.message || event.message));
  const data = fixtures(options.empty);
  const calls = [];
  let user = options.user === undefined ? clone(admin) : options.user;
  let setupRequired = Boolean(options.setup);
  let expireNextAdmin = false;
  let sequence = 1;
  const fail = (status, code) => ({ok: false, status, json: async () => ({error: {code, message: 'Synthetic API error'}})});
  const success = body => ({ok: true, status: 200, json: async () => clone(body)});
  window.fetch = async (input, request = {}) => {
    const url = new URL(input, window.location.origin);
    const route = url.pathname;
    const method = request.method || 'GET';
    const body = request.body ? JSON.parse(request.body) : null;
    calls.push({route, method, body, headers: request.headers, credentials: request.credentials});
    if (options.networkFailure && route === '/api/config') throw new TypeError('Synthetic network failure');
    if (method === 'POST' && options.busyRoutes?.includes(route)) return fail(503, 'server_busy');
    if (route === '/api/config') return success({company: data.company, setup_required: setupRequired, email_enabled: false, registration_enabled: true, application_uploads: {resume_max_mb: 8, photo_max_mb: 2}});
    if (route === '/api/auth/session') return success({user, csrf_token: user ? 'test-only-csrf-token' : null});
    if (route === '/api/setup') {
      if (options.setupLocked) return fail(409, 'setup_complete');
      user = {...clone(admin), name: body.name, email: body.email}; setupRequired = false;
      return success({user, csrf_token: 'test-only-csrf-token'});
    }
    if (route === '/api/auth/login') { user = clone(admin); return success({user, csrf_token: 'test-only-csrf-token'}); }
    if (route.startsWith('/api/admin/') && expireNextAdmin) { expireNextAdmin = false; user = null; return fail(401, 'authentication_required'); }
    if (method !== 'GET' && user) assert.equal(request.headers['X-CSRF-Token'], 'test-only-csrf-token', 'Authenticated writes require the session CSRF header');
    if (route === '/api/auth/logout') { user = null; return success({ok: true}); }
    if (route === '/api/auth/change-password') return body.current_password === 'wrong-current-password' ? fail(401, 'invalid_credentials') : success({ok: true});
    if (route === '/api/admin/overview') return success({jobs_total: data.jobs.length, jobs_published: data.jobs.filter(job => job.status === 'published').length, candidates_total: data.candidates.length, applications_total: data.applications.length, enquiries_new: data.enquiries.filter(record => record.status === 'new').length, applications_by_status: {new: data.applications.length}, recent_applications: data.applications});
    if (route === '/api/admin/settings') { if (method === 'PATCH') Object.assign(data.company, body); return success(data.company); }
    const match = route.match(/^\/api\/admin\/(jobs|candidates|applications|enquiries|audit)(?:\/([^/]+))?$/);
    if (!match) throw new Error('Unexpected API route: ' + method + ' ' + route);
    const [, kind, id] = match;
    const records = data[kind];
    if (method === 'GET' && !id) {
      const q = url.searchParams.get('q')?.toLowerCase();
      const filtered = records.filter(record => (!q || JSON.stringify(record).toLowerCase().includes(q)) && (!url.searchParams.get('status') || record.status === url.searchParams.get('status')) && (!url.searchParams.get('type') || record.type === url.searchParams.get('type')) && (!url.searchParams.get('job_id') || record.job_id === url.searchParams.get('job_id')));
      return success(pageResult(filtered, url.searchParams));
    }
    const record = records.find(item => item.id === id);
    if (method === 'GET' && record) return success(kind === 'candidates' ? {...record, applications: data.applications.filter(item => item.candidate_id === id)} : record);
    if (method === 'POST') {
      const created = {id: kind + '-created-' + (++sequence), ...body, created_at: stamp, updated_at: stamp};
      if (kind === 'jobs') Object.assign(created, {slug: 'created-job-' + sequence, city_slug: 'test-city', applications_count: 0});
      if (kind === 'candidates') { Object.assign(created, {user_id: 'created-user-' + sequence, active: true, resume: null, photo: null, admin_notes: ''}); delete created.password; }
      records.push(created); return success(created);
    }
    if (!record) return fail(404, 'not_found');
    if (method === 'PATCH') { Object.assign(record, body); return success(record); }
    if (method === 'DELETE') { records.splice(records.indexOf(record), 1); return success({ok: true}); }
    throw new Error('Unexpected method: ' + method);
  };
  window.eval(source);
  await until(() => document.querySelector('.auth-card,.full-error,.side-nav'));
  if (document.querySelector('.side-nav')) await until(() => !document.querySelector('#view-content .loading-area'));
  return {
    window, document, dom, data, calls, failures,
    expireSession() { expireNextAdmin = true; },
    close() { dom.window.close(); },
    async navigate(view) {
      const previousRequests = calls.length;
      document.querySelector('[data-view="' + view + '"]').click();
      await until(() => calls.length > previousRequests && document.querySelector('[data-view="' + view + '"][aria-current="page"]') && !document.querySelector('#view-content .loading-area'));
    },
    set(name, value, parent = document) {
      const control = parent.querySelector('[name="' + name + '"]'); assert.ok(control, 'Missing field ' + name);
      if (control.type === 'checkbox') control.checked = Boolean(value); else control.value = value;
      control.dispatchEvent(new window.Event('input', {bubbles: true})); control.dispatchEvent(new window.Event('change', {bubbles: true}));
      return control;
    },
    submit(form) { form.dispatchEvent(new window.Event('submit', {bubbles: true, cancelable: true})); },
    button(text, parent = document) { const found = [...parent.querySelectorAll('button')].find(item => item.textContent.trim() === text); assert.ok(found, 'Missing button: ' + text); return found; },
    assertHealthy() { assert.deepEqual(failures, []); assert.equal(document.querySelector('.full-error'), null); assert.equal(document.querySelector('.notice.error:not([hidden])'), null); }
  };
}

function modalForm(ui) { const form = ui.document.querySelector('#admin-modal[open] form'); assert.ok(form, 'Expected open editor form'); return form; }
async function confirmDelete(ui) {
  const dialog = ui.document.getElementById('admin-confirm'); assert.ok(dialog.open);
  const checkbox = dialog.querySelector('input[type=checkbox]'); assert.ok(checkbox);
  checkbox.checked = true; checkbox.dispatchEvent(new ui.window.Event('change', {bubbles: true}));
  dialog.querySelector('.button.danger').click();
  await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area'));
}

test('login boots in RU and EN, wraps password safely, and signs in', async () => {
  for (const lang of ['ru', 'en']) {
    const ui = await openUI({user: null, lang});
    try {
      ui.assertHealthy();
      assert.equal(ui.document.documentElement.lang, lang);
      const field = ui.document.querySelector('.password-wrap input[name=password]'); assert.ok(field);
      const reveal = ui.document.querySelector('.password-wrap button'); reveal.click(); assert.equal(field.type, 'text'); reveal.click(); assert.equal(field.type, 'password');
      ui.set('email', 'admin@example.test'); ui.set('password', 'synthetic-password-123'); ui.submit(ui.document.querySelector('.auth-card form'));
      await until(() => ui.document.querySelector('.side-nav') && !ui.document.querySelector('#view-content .loading-area'));
      ui.assertHealthy(); assert.ok(ui.calls.some(call => call.route === '/api/auth/login' && call.method === 'POST'));
    } finally { ui.close(); }
  }
});

test('first-admin setup validates matching passwords and creates the session', async () => {
  const ui = await openUI({user: null, setup: true});
  try {
    ui.assertHealthy(); assert.equal(ui.document.querySelectorAll('.password-wrap').length, 3);
    ui.set('token', 'synthetic-bootstrap-token-only'); ui.set('name', 'QA Administrator'); ui.set('email', 'admin@example.test');
    ui.set('password', 'synthetic-password-123'); ui.set('password_confirm', 'different-password-123');
    const form = ui.document.querySelector('.auth-card form'); ui.submit(form);
    await until(() => form.querySelector('.notice.error:not([hidden])'));
    assert.match(form.textContent, /passwords do not match/); assert.ok(!ui.calls.some(call => call.route === '/api/setup'));
    ui.set('password_confirm', 'synthetic-password-123'); ui.submit(form);
    await until(() => ui.document.querySelector('.side-nav') && !ui.document.querySelector('#view-content .loading-area'));
    ui.assertHealthy(); assert.equal(ui.calls.find(call => call.route === '/api/setup').body.token, 'synthetic-bootstrap-token-only');
  } finally { ui.close(); }
});

test('server-busy password-operation responses are localized and retain the retryable form', async () => {
  for (const lang of ['ru', 'en']) {
    const ui = await openUI({user: null, lang, busyRoutes: ['/api/auth/login']});
    try {
      ui.set('email', 'admin@example.test'); ui.set('password', 'synthetic-password-123');
      const form = ui.document.querySelector('.auth-card form'); ui.submit(form);
      await until(() => form.querySelector('.notice.error:not([hidden])') && form.dataset.submitting === 'false');
      assert.match(form.textContent, lang === 'ru' ? /Сервер временно занят/ : /The server is busy/);
      assert.equal(form.querySelector('[name=password]').disabled, false);
      assert.equal(form.querySelector('[name=email]').value, 'admin@example.test');
      assert.equal(ui.document.querySelector('.side-nav'), null); assert.deepEqual(ui.failures, []);
    } finally { ui.close(); }
  }
});

test('locked setup shows a useful error, and candidate sessions cannot open admin views', async () => {
  const setup = await openUI({user: null, setup: true, setupLocked: true});
  try {
    setup.set('token', 'synthetic-bootstrap-token-only'); setup.set('name', 'QA Administrator'); setup.set('email', 'admin@example.test'); setup.set('password', 'synthetic-password-123'); setup.set('password_confirm', 'synthetic-password-123'); setup.submit(setup.document.querySelector('.auth-card form'));
    await until(() => setup.document.querySelector('.notice.error:not([hidden])'));
    assert.match(setup.document.body.textContent, /setup token is invalid or initial setup is already complete/);
    assert.equal(setup.document.querySelector('.side-nav'), null); assert.deepEqual(setup.failures, []);
  } finally { setup.close(); }
  const candidate = await openUI({user: {...admin, role: 'candidate'}});
  try { candidate.assertHealthy(); assert.ok(candidate.document.querySelector('.account-blocked')); assert.ok(candidate.document.querySelector('a[href="/en/account"]')); assert.equal(candidate.calls.filter(call => call.route.startsWith('/api/admin/')).length, 0); }
  finally { candidate.close(); }
});

test('all seven populated admin views render in both languages without unsafe HTML', async () => {
  for (const lang of ['ru', 'en']) {
    const ui = await openUI({lang});
    try {
      for (const view of ['overview', 'jobs', 'candidates', 'applications', 'enquiries', 'settings', 'audit']) {
        await ui.navigate(view); ui.assertHealthy(); assert.ok(ui.document.querySelector('#view-content').textContent.trim(), 'Empty ' + view + ' screen');
        if (view === 'overview' || view === 'jobs') {
          exportSnapshot(ui, view + '-' + lang);
          if (process.env.QA_SNAPSHOT_DIR) {
            const snapshot = new JSDOM(fs.readFileSync(path.join(process.env.QA_SNAPSHOT_DIR, 'admin-' + view + '-' + lang + '.html'), 'utf8'));
            try { assert.equal(snapshot.window.document.querySelector('.language-picker select').value, lang); }
            finally { snapshot.window.close(); }
          }
        }
      }
      await ui.navigate('candidates');
      assert.match(ui.document.body.textContent, /<img src=x onerror=alert\(1\)>/);
      assert.equal(ui.document.querySelector('img[src="x"]'), null);
      await ui.navigate('settings'); assert.equal(ui.document.querySelectorAll('.password-wrap').length, 3);
    } finally { ui.close(); }
  }
});

test('all admin empty states render honestly and offer usable actions', async () => {
  const ui = await openUI({empty: true});
  try {
    for (const view of ['overview', 'jobs', 'candidates', 'applications', 'enquiries', 'audit']) { await ui.navigate(view); ui.assertHealthy(); assert.ok(ui.document.querySelector('.empty-state'), view + ' has an empty state'); }
    await ui.navigate('jobs'); ui.button('Create a job', ui.document.querySelector('.empty-state')).click(); assert.ok(modalForm(ui));
  } finally { ui.close(); }
});

test('job creation, update, filter and named deletion send correct API writes', async () => {
  const ui = await openUI();
  try {
    await ui.navigate('jobs'); ui.document.querySelector('.heading-actions button').click();
    let form = modalForm(ui);
    for (const [name, value] of Object.entries({title_ru: 'Новая вакансия QA', title_en: 'Created QA vacancy', description_ru: 'Тестовое описание вакансии.', description_en: 'Synthetic job description.', city: 'London', country_code: 'gb', status: 'published', salary_min: '900', salary_max: '100'})) ui.set(name, value, form);
    ui.submit(form); await until(() => form.querySelector('.notice.error:not([hidden])')); assert.match(form.textContent, /Minimum salary cannot exceed/);
    ui.set('salary_max', '1000', form); ui.submit(form);
    await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area'));
    const created = ui.data.jobs.find(job => job.title_en === 'Created QA vacancy'); assert.ok(created); assert.equal(created.country_code, 'GB');
    const post = ui.calls.find(call => call.route === '/api/admin/jobs' && call.method === 'POST'); assert.equal(post.headers['X-CSRF-Token'], 'test-only-csrf-token'); assert.equal(post.credentials, 'same-origin');
    ui.button('Created QA vacancy').click(); form = modalForm(ui); ui.set('city', 'Manchester', form); ui.submit(form);
    await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area')); assert.equal(created.city, 'Manchester');
    const filters = ui.document.querySelector('.filter-bar'); ui.set('q', 'Created QA vacancy', filters); ui.submit(filters);
    await until(() => !ui.document.querySelector('#view-content .loading-area') && ui.document.querySelectorAll('.data-table tbody tr').length === 1);
    ui.document.querySelector('[aria-label="Delete: Created QA vacancy"]').click();
    await until(() => ui.document.getElementById('admin-confirm').open); assert.match(ui.document.getElementById('admin-confirm').textContent, /Created QA vacancy/);
    await confirmDelete(ui); assert.ok(!ui.data.jobs.some(job => job.id === created.id)); ui.assertHealthy();
  } finally { ui.close(); }
});

test('candidate create/edit/detail and permanent delete preserve private-file routing', async () => {
  const ui = await openUI();
  try {
    await ui.navigate('candidates'); ui.document.querySelector('.data-table .text-button').click();
    await until(() => ui.document.querySelector('#admin-modal a[href="/api/files/resume-1"]'));
    exportSnapshot(ui, 'candidate-detail-en');
    assert.equal(ui.document.querySelector('#admin-modal a[href^="https://untrusted.invalid"]'), null);
    assert.ok(ui.document.querySelector('#admin-modal a[href="/api/files/photo-1"]'));
    ui.button('Close', ui.document.getElementById('admin-modal')).click(); await until(() => !ui.document.getElementById('admin-modal').open);
    ui.document.querySelector('.heading-actions button').click(); let form = modalForm(ui);
    ui.set('name', 'Created QA Candidate', form); ui.set('email', 'created@example.test', form); ui.set('password', 'synthetic-candidate-password', form); ui.submit(form);
    await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area'));
    const created = ui.data.candidates.find(profile => profile.email === 'created@example.test'); assert.ok(created);
    ui.document.querySelector('[aria-label="Edit: Created QA Candidate"]').click(); form = modalForm(ui);
    assert.equal(form.querySelector('[name=email]').disabled, true); ui.set('active', false, form); ui.set('admin_notes', 'Synthetic internal note', form); ui.submit(form);
    await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area')); assert.equal(created.active, false);
    ui.button('Created QA Candidate').click(); await until(() => ui.document.querySelector('#admin-modal .profile-heading'));
    ui.button('Delete', ui.document.getElementById('admin-modal')).click(); await until(() => ui.document.getElementById('admin-confirm').open);
    assert.match(ui.document.getElementById('admin-confirm').textContent, /Created QA Candidate.*created@example.test/); await confirmDelete(ui);
    assert.ok(!ui.data.candidates.some(profile => profile.id === created.id)); ui.assertHealthy();
  } finally { ui.close(); }
});

test('application review uses snapshot files, saves status/notes and filters results', async () => {
  const ui = await openUI();
  try {
    await ui.navigate('applications'); ui.document.querySelector('.data-table .text-button').click();
    await until(() => ui.document.querySelector('#admin-modal form'));
    assert.ok(ui.document.querySelector('#admin-modal a[href="/api/files/snapshot-resume-1"]'));
    const form = modalForm(ui); ui.set('status', 'interview', form); ui.set('admin_notes', 'Synthetic interview note', form); ui.submit(form);
    await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area'));
    assert.equal(ui.data.applications[0].status, 'interview'); assert.equal(ui.data.applications[0].admin_notes, 'Synthetic interview note');
    const filters = ui.document.querySelector('.filter-bar'); ui.set('status', 'interview', filters); ui.set('job_id', 'job-1', filters); ui.submit(filters);
    await until(() => !ui.document.querySelector('#view-content .loading-area')); ui.assertHealthy();
  } finally { ui.close(); }
});

test('enquiry review saves status/notes and requires named deletion confirmation', async () => {
  const ui = await openUI();
  try {
    await ui.navigate('enquiries'); ui.button('QA Employer').click(); let form = modalForm(ui);
    ui.set('status', 'contacted', form); ui.set('admin_notes', 'Synthetic follow-up note', form); ui.submit(form);
    await until(() => !ui.document.getElementById('admin-modal').open && !ui.document.querySelector('#view-content .loading-area'));
    assert.equal(ui.data.enquiries[0].status, 'contacted'); assert.equal(ui.data.enquiries[0].admin_notes, 'Synthetic follow-up note');
    ui.button('QA Employer').click(); ui.button('Delete', ui.document.getElementById('admin-modal')).click(); await until(() => ui.document.getElementById('admin-confirm').open);
    assert.match(ui.document.getElementById('admin-confirm').textContent, /QA Employer.*Example company/); await confirmDelete(ui); assert.equal(ui.data.enquiries.length, 0); ui.assertHealthy();
  } finally { ui.close(); }
});

test('settings save and invalid current-password errors do not destroy the admin session', async () => {
  const ui = await openUI();
  try {
    await ui.navigate('settings'); const form = ui.document.querySelector('.settings-grid form'); ui.set('contact_email', 'contact@example.test', form); ui.submit(form);
    await until(() => form.dataset.submitting === 'false'); assert.equal(ui.data.company.contact_email, 'contact@example.test');
    const passwordForm = ui.document.querySelector('.settings-grid section:nth-child(2) form');
    ui.set('current_password', 'wrong-current-password', passwordForm); ui.set('new_password', 'new-synthetic-password-123', passwordForm); ui.set('password_confirm', 'new-synthetic-password-123', passwordForm); ui.submit(passwordForm);
    await until(() => passwordForm.querySelector('.notice.error:not([hidden])')); assert.match(passwordForm.textContent, /current password is incorrect/); assert.ok(ui.document.querySelector('.side-nav'));
    ui.set('current_password', 'correct-synthetic-password', passwordForm); ui.submit(passwordForm); await until(() => passwordForm.dataset.submitting === 'false' && passwordForm.querySelector('[name=new_password]').value === '');
    ui.assertHealthy();
  } finally { ui.close(); }
});

test('unsaved-change language guard retains inputs until explicit discard', async () => {
  const ui = await openUI();
  try {
    await ui.navigate('settings'); ui.set('contact_phone', '+1 555 000 1234');
    const language = ui.document.querySelector('.language-picker select'); language.value = 'ru'; language.dispatchEvent(new ui.window.Event('change', {bubbles: true}));
    await until(() => ui.document.getElementById('admin-confirm').open); ui.button('Keep editing', ui.document.getElementById('admin-confirm')).click();
    await until(() => !ui.document.getElementById('admin-confirm').open); assert.equal(ui.document.documentElement.lang, 'en'); assert.equal(ui.document.querySelector('[name=contact_phone]').value, '+1 555 000 1234');
    language.value = 'ru'; language.dispatchEvent(new ui.window.Event('change', {bubbles: true})); await until(() => ui.document.getElementById('admin-confirm').open); ui.button('Discard changes', ui.document.getElementById('admin-confirm')).click();
    await until(() => ui.document.documentElement.lang === 'ru' && !ui.document.querySelector('#view-content .loading-area')); assert.equal(ui.window.localStorage.getItem('akber_language'), 'ru'); ui.assertHealthy();
  } finally { ui.close(); }
});

test('session expiry clears private screens, while boot connection errors offer retry', async () => {
  const ui = await openUI();
  try { ui.expireSession(); ui.button('Refresh', ui.document.querySelector('.heading-actions')).click(); await until(() => ui.document.querySelector('.auth-card')); assert.equal(ui.document.querySelector('.side-nav'), null); assert.match(ui.document.body.textContent, /session has expired/); assert.deepEqual(ui.failures, []); }
  finally { ui.close(); }
  const offline = await openUI({user: null, networkFailure: true});
  try { assert.ok(offline.document.querySelector('.full-error')); assert.ok(offline.button('Try again')); assert.deepEqual(offline.failures, []); }
  finally { offline.close(); }
});
