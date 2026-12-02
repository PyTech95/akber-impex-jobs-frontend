'use strict';

// Execute the shipped scripts in a virtual DOM. All API data and uploads below are
// synthetic, and fetch is replaced before application code runs. No server,
// browser automation, external requests or live account authentication is used.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');

const dist = path.join(__dirname, '..', 'dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const translations = fs.readFileSync(path.join(dist, 'i18n.js'), 'utf8');
const appSource = fs.readFileSync(path.join(dist, 'app.js'), 'utf8');
const clone = value => structuredClone(value);
const ok = (body, statusCode = 200) => ({statusCode, body});
const failure = (code, statusCode = 422) => ok({error:{code, message:'Synthetic server error'}}, statusCode);
const csrf = 'synthetic-ui-test-csrf-token';
const resume = {id:'resume-test',kind:'resume',filename:'Synthetic CV.pdf',mime_type:'application/pdf',size:2048,url:'/api/files/resume-test'};
const photo = {id:'photo-test',kind:'photo',filename:'Synthetic photo.png',mime_type:'image/png',size:1024,url:'/api/files/photo-test'};
const candidate = {id:'candidate-test',name:'Synthetic Candidate',email:'candidate@example.test',role:'candidate',preferred_language:'en',active:true,created_at:'2026-12-03T06:00:00Z'};
const baseProfile = {id:'profile-test',user_id:'candidate-test',name:candidate.name,email:candidate.email,phone:'',city:'',headline:'Recruitment professional',experience:'Synthetic experience for testing.',skills:'Communication',preferred_language:'en',resume:null,photo:null,created_at:candidate.created_at,updated_at:candidate.created_at};
const baseJob = {id:'job-test',slug:'synthetic-role',title_ru:'Тестовая должность',title_en:'Synthetic role',description_ru:'Описание используется только в виртуальном тесте.',description_en:'This vacancy exists only in a virtual DOM test.',requirements_ru:'Внимание к деталям.',requirements_en:'Attention to detail.',city:'Москва',city_slug:'moskva',country_code:'RU',category:'administration',employment_type:'full_time',remote_mode:'hybrid',salary_min:null,salary_max:null,currency:'RUB',status:'published',created_at:candidate.created_at,updated_at:candidate.created_at,valid_until:null};
function application(overrides = {}) {
  return {id:'application-test',candidate_id:'profile-test',job_id:'job-test',job_title_ru:baseJob.title_ru,job_title_en:baseJob.title_en,job_city:baseJob.city,status:'new',message:'Synthetic cover message',resume:clone(resume),photo:null,created_at:candidate.created_at,updated_at:candidate.created_at,...overrides};
}
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return {promise, resolve}; }
async function until(predicate, description = 'expected UI state') {
  const start = Date.now();
  while (Date.now() - start < 3000) { if (predicate()) return; await new Promise(resolve => setTimeout(resolve, 5)); }
  assert.fail('Timed out waiting for ' + description);
}
async function createUI(t, options = {}) {
  const consoleErrors = [];
  const unexpectedRequests = [];
  const requests = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => consoleErrors.push(error.message));
  const dom = new JSDOM(html, {url:'https://akber-ui.example.test' + (options.route || '/en/account'),runScripts:'outside-only',pretendToBeVisual:true,virtualConsole});
  const {window} = dom;
  const data = {
    user: options.user === undefined ? clone(candidate) : clone(options.user),
    profile: {...clone(baseProfile),...clone(options.profile || {})},
    jobs: clone(options.jobs || [baseJob]),
    applications: clone(options.applications || []),
    company: {name:'AKBER IMPEX',city:'Москва, Россия',contact_email:'',contact_phone:'',privacy_email:'',website_url:'',...options.company}
  };
  window.Headers = global.Headers;
  window.HTMLElement.prototype.scrollIntoView = function () {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function (value = '') { this.returnValue = value; this.open = false; this.dispatchEvent(new window.Event('close')); };
  window.addEventListener('error', event => consoleErrors.push(event.message));
  window.fetch = async (endpoint, init = {}) => {
    const address = new URL(endpoint, window.location.href);
    assert.equal(address.origin, window.location.origin, 'all requests remain same-origin');
    const method = init.method || 'GET';
    const request = {path:address.pathname,query:address.searchParams,method,headers:new Headers(init.headers),credentials:init.credentials,body:typeof init.body === 'string' ? JSON.parse(init.body) : init.body};
    requests.push(request);
    const key = method + ' ' + address.pathname;
    let response;
    if (options.handlers?.[key]) response = await options.handlers[key](request, data, window);
    else if (key === 'GET /api/config') response = ok({company:data.company,registration_enabled:true,setup_required:false,email_enabled:false,application_uploads:{resume_max_mb:8,photo_max_mb:2}});
    else if (key === 'GET /api/auth/session') response = ok({user:data.user,csrf_token:data.user ? csrf : null});
    else if (key === 'GET /api/meta') response = ok({cities:[],categories:[],employment_types:[],remote_modes:[]});
    else if (key === 'GET /api/candidate/profile') response = ok(data.profile);
    else if (key === 'GET /api/candidate/applications') response = ok({items:data.applications,total:data.applications.length,page:Number(address.searchParams.get('page') || 1),page_size:Number(address.searchParams.get('page_size') || 10)});
    else if (key === 'GET /api/jobs') response = ok({items:data.jobs,total:data.jobs.length,page:1,page_size:12});
    else if (method === 'GET' && address.pathname.startsWith('/api/jobs/')) {
      const job = data.jobs.find(item => item.slug === decodeURIComponent(address.pathname.slice('/api/jobs/'.length)));
      response = job ? ok(job) : failure('job_not_found',404);
    } else { unexpectedRequests.push(key); response = failure('unexpected_test_request',500); }
    return {ok:response.statusCode >= 200 && response.statusCode < 300,status:response.statusCode,json:async () => clone(response.body)};
  };
  t.after(() => {
    dom.window.close();
    assert.deepEqual(unexpectedRequests, [], 'all API requests are explicitly covered by the synthetic fixture');
    assert.deepEqual(consoleErrors, [], 'application scripts must not produce virtual DOM runtime errors');
  });
  window.eval(translations + '\n//# sourceURL=public-i18n.js');
  window.eval(appSource + '\n//# sourceURL=public-app.js');
  const document = window.document;
  const query = selector => document.querySelector(selector);
  await until(() => query('#main').getAttribute('aria-busy') === 'false', 'initial page rendering');
  return {
    dom,window,document,data,requests,query,
    text: selector => query(selector)?.textContent || '',
    mutations: () => requests.filter(request => request.method !== 'GET'),
    submit: selector => { const form = typeof selector === 'string' ? query(selector) : selector; assert.ok(form, 'form exists'); form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})); },
    set: (form, name, value) => { const field = query(form).elements.namedItem(name); assert.ok(field, name + ' field exists'); if (field.type === 'checkbox') field.checked = value; else field.value = value; },
    chooseFile: (selector, file) => Object.defineProperty(query(selector), 'files', {configurable:true,value:[file]})
  };
}
function snapshot(ui, filename) {
  if (!process.env.QA_SNAPSHOT_DIR) return;
  const rootElement = ui.document.documentElement.cloneNode(true);
  rootElement.querySelectorAll('script,noscript').forEach(node => node.remove());
  // Snapshot-only stand-in for authenticated synthetic file URLs. The running
  // application is untouched, and no private file access is bypassed.
  rootElement.querySelectorAll('img[src^="/api/files/"]').forEach(node => {
    node.setAttribute('src','/assets/favicon.svg');
    node.setAttribute('alt','Synthetic profile image for layout review');
  });
  fs.mkdirSync(process.env.QA_SNAPSHOT_DIR,{recursive:true});
  fs.writeFileSync(path.join(process.env.QA_SNAPSHOT_DIR,filename),'<!doctype html>\n' + rootElement.outerHTML);
}
function assertMutation(request, method, endpoint) {
  assert.equal(request.method, method);
  assert.equal(request.path, endpoint);
  assert.equal(request.credentials, 'same-origin');
  assert.equal(request.headers.get('X-CSRF-Token'), csrf);
}

test('English company location translates exact Moscow defaults in hero, About and footer', async t => {
  const ui = await createUI(t, {route:'/en/',user:null,jobs:[]});
  await until(() => ui.query('#home-jobs .empty-state'));
  for (const selector of ['.photo-location','.about-meta>span','.footer-contact>p']) assert.equal(ui.text(selector), 'Moscow, Russia');
  snapshot(ui,'public_home_en.html');
});
test('custom administrator company locations remain literal, escaped text', async t => {
  const location = 'London & Bristol <regional team>';
  const ui = await createUI(t, {route:'/en/',user:null,jobs:[],company:{city:location}});
  for (const selector of ['.photo-location','.about-meta>span','.footer-contact>p']) assert.equal(ui.text(selector), location);
  assert.equal(ui.query('regional'),null);
});
test('Russian page localizes the known English company default', async t => {
  const ui = await createUI(t, {route:'/ru/',user:null,jobs:[],company:{city:'Moscow, Russia'}});
  assert.equal(ui.text('.photo-location'),'Москва, Россия');
  await until(() => ui.query('#home-jobs .empty-state'));
  snapshot(ui,'public_home_ru.html');
});

test('candidate profile renders safely and saves only after API persistence', async t => {
  const pending = deferred();
  const ui = await createUI(t, {profile:{resume:clone(resume),photo:clone(photo),headline:'<img src=x onerror=alert(1)>',admin_notes:'Private synthetic recruiter note'},handlers:{'PATCH /api/candidate/profile':async (request,data) => { await pending.promise; Object.assign(data.profile,request.body); return ok(data.profile); }}});
  await until(() => ui.query('#profile-form'));
  assert.equal(ui.text('.account-heading h1'),'Hello, Synthetic.');
  assert.equal(ui.query('#profile-form [name=email]').readOnly,true);
  assert.equal(ui.query('#profile-form [name=headline]').value,'<img src=x onerror=alert(1)>');
  assert.equal(ui.query('#profile-form img'),null);
  assert.ok(!ui.text('#main').includes('Private synthetic recruiter note'));
  assert.equal(ui.query('.profile-avatar img').getAttribute('src'),'/api/files/photo-test');
  assert.equal(ui.query('#document-resume a').getAttribute('href'),'/api/files/resume-test');
  snapshot(ui,'public_account_profile_en.html');
  ui.set('#profile-form','name','Updated Candidate');
  ui.set('#profile-form','headline','Updated headline');
  ui.set('#profile-form','preferred_language','ru');
  ui.submit('#profile-form');
  await until(() => ui.mutations().length === 1);
  assertMutation(ui.mutations()[0],'PATCH','/api/candidate/profile');
  assert.equal(ui.mutations()[0].body.name,'Updated Candidate');
  assert.equal(ui.mutations()[0].body.headline,'Updated headline');
  assert.equal(ui.mutations()[0].body.preferred_language,'ru');
  assert.ok(!Object.hasOwn(ui.mutations()[0].body,'email'),'readonly email is never sent as an implicit change');
  assert.ok(ui.query('#profile-form button[type=submit]').disabled);
  assert.ok(!ui.text('#profile-form').includes('Your profile has been saved.'));
  pending.resolve();
  await until(() => ui.query('#profile-form .form-status.success'));
  assert.equal(ui.text('#account-name'),'Updated');
  assert.equal(ui.query('#profile-form button[type=submit]').disabled,false);
  assert.equal(ui.window.localStorage.getItem('akber_language'),'ru');
});
test('failed profile save preserves entered values and shows a localized failure', async t => {
  const ui = await createUI(t, {route:'/ru/account',handlers:{'PATCH /api/candidate/profile':() => failure('validation_error')}});
  await until(() => ui.query('#profile-form'));
  assert.equal(ui.text('.account-heading h1'),'Здравствуйте, Synthetic.');
  ui.set('#profile-form','headline','Changed but not persisted');
  ui.submit('#profile-form');
  await until(() => ui.query('#profile-form .form-status.error:not([hidden])')); 
  assert.equal(ui.query('#profile-form [name=headline]').value,'Changed but not persisted');
  assert.equal(ui.text('#profile-form .form-status'),ui.window.AKBER_TRANSLATIONS.ru.invalidInput);
  assert.equal(ui.query('#profile-form .form-status.success'),null);
  assert.equal(ui.query('#profile-form button[type=submit]').disabled,false);
});
test('résumé upload uses multipart data, CSRF and the returned private file link', async t => {
  const ui = await createUI(t, {handlers:{'POST /api/candidate/files':(request,data) => { data.profile.resume = clone(resume); return ok(resume,201); }}});
  await until(() => ui.query('#document-resume input[type=file]'));
  const file = new ui.window.File(['%PDF-1.4\nSynthetic virtual test'],'Synthetic CV.pdf',{type:'application/pdf'});
  ui.chooseFile('#document-resume input[type=file]',file);
  ui.submit('#document-resume form');
  await until(() => ui.query('#document-resume .current-file a'));
  assertMutation(ui.mutations()[0],'POST','/api/candidate/files');
  assert.equal(ui.mutations()[0].headers.has('Content-Type'),false,'the browser must add the multipart boundary');
  assert.equal(ui.mutations()[0].body.get('kind'),'resume');
  assert.equal(ui.mutations()[0].body.get('file').name,'Synthetic CV.pdf');
  assert.equal(ui.query('#document-resume .current-file a').getAttribute('href'),'/api/files/resume-test');
  assert.ok(ui.query('#document-resume .form-status.success'));
});
test('photo upload updates the private thumbnail and candidate avatar', async t => {
  const ui = await createUI(t, {handlers:{'POST /api/candidate/files':(request,data) => { data.profile.photo = clone(photo); return ok(photo,201); }}});
  await until(() => ui.query('#document-photo input[type=file]'));
  ui.chooseFile('#document-photo input[type=file]',new ui.window.File(['synthetic-image'],'Synthetic photo.png',{type:'image/png'}));
  ui.submit('#document-photo form');
  await until(() => ui.query('#document-photo .document-photo'));
  assert.equal(ui.mutations()[0].body.get('kind'),'photo');
  assert.equal(ui.query('.profile-avatar img').getAttribute('src'),'/api/files/photo-test');
  assert.equal(ui.query('#document-photo .document-photo').getAttribute('src'),'/api/files/photo-test');
});
test('unsupported uploads are rejected before any mutation', async t => {
  const ui = await createUI(t, {route:'/ru/account'});
  await until(() => ui.query('#document-resume input[type=file]'));
  ui.chooseFile('#document-resume input[type=file]',new ui.window.File(['<script>bad</script>'],'wrong.html',{type:'text/html'}));
  ui.submit('#document-resume form');
  await until(() => ui.query('#document-resume .form-status.error'));
  assert.equal(ui.mutations().length,0);
  assert.equal(ui.query('#document-resume .current-file'),null);
});
test('document removal requires confirmation and refreshes only after success', async t => {
  const ui = await createUI(t, {profile:{resume:clone(resume)},handlers:{'DELETE /api/candidate/files/resume-test':(request,data) => {data.profile.resume=null;return ok({ok:true});}}});
  await until(() => ui.query('#document-resume [data-remove-file]'));
  ui.query('#document-resume [data-remove-file]').click();
  assert.equal(ui.query('#confirm-dialog').open,true);
  assert.equal(ui.text('#confirm-description'),resume.filename);
  assert.equal(ui.mutations().length,0);
  ui.query('#confirm-dialog').close('cancel');
  await new Promise(resolve => setTimeout(resolve,0));
  assert.equal(ui.mutations().length,0);
  ui.query('#document-resume [data-remove-file]').click();
  ui.query('#confirm-dialog').close('confirm');
  await until(() => ui.query('#document-resume .no-file'));
  assertMutation(ui.mutations()[0],'DELETE','/api/candidate/files/resume-test');
  assert.equal(ui.query('#document-resume .current-file'),null);
});
test('an application-retained résumé remains visible after the API rejects removal', async t => {
  const ui = await createUI(t, {profile:{resume:clone(resume)},handlers:{'DELETE /api/candidate/files/resume-test':() => failure('file_in_use',409)}});
  await until(() => ui.query('#document-resume [data-remove-file]'));
  ui.query('#document-resume [data-remove-file]').click();
  ui.query('#confirm-dialog').close('confirm');
  await until(() => ui.query('[data-document-error]').hidden === false);
  assert.ok(ui.text('[data-document-error]').includes('attached to an application'));
  assert.ok(ui.query('#document-resume .current-file a'));
  assert.equal(ui.query('#document-resume [data-remove-file]').disabled,false);
});

test('application history localizes statuses, escapes messages and confirms withdrawal', async t => {
  const ui = await createUI(t, {route:'/ru/account?tab=applications',applications:[application({message:'<img src=x onerror=alert(1)>',admin_notes:'Synthetic private note'}),application({id:'old-application',job_id:'old-job',status:'withdrawn',job_title_ru:'Прошлая заявка'})],handlers:{'PATCH /api/candidate/applications/application-test/withdraw':(request,data) => {data.applications[0].status='withdrawn';return ok(data.applications[0]);}}});
  await until(() => ui.query('.application-list'));
  assert.equal(ui.document.querySelectorAll('.application-card').length,2);
  assert.ok(ui.text('.application-list').includes('Получен'));
  assert.ok(ui.text('.application-list').includes('Отозван'));
  assert.equal(ui.query('.application-message img'),null);
  assert.ok(ui.text('.application-message').includes('<img src=x onerror=alert(1)>'));
  assert.ok(!ui.text('#main').includes('Synthetic private note'));
  assert.equal(ui.document.querySelectorAll('[data-withdraw]').length,1);
  assert.equal(ui.query('.application-actions a').getAttribute('href'),'/api/files/resume-test');
  snapshot(ui,'public_account_applications_ru.html');
  ui.query('[data-withdraw]').click();
  assert.equal(ui.query('#confirm-dialog').open,true);
  assert.ok(ui.text('#confirm-description').includes(baseJob.title_ru));
  assert.equal(ui.mutations().length,0);
  ui.query('#confirm-dialog').close('confirm');
  await until(() => ui.query('#account-content>.form-status.success'));
  assertMutation(ui.mutations()[0],'PATCH','/api/candidate/applications/application-test/withdraw');
  assert.equal(ui.document.querySelectorAll('[data-withdraw]').length,0);
  assert.ok(ui.requests.filter(request => request.path==='/api/candidate/applications').length>=2,'history is reloaded after withdrawal');
});
test('empty application history offers the real job route without synthetic cards', async t => {
  const ui = await createUI(t, {route:'/en/account?tab=applications'});
  await until(() => ui.query('#account-content .empty-state'));
  assert.equal(ui.query('.application-card'),null);
  assert.equal(ui.query('#account-content .empty-state a').getAttribute('href'),'/en/jobs');
});
test('application load failure has a functional retry and does not become an empty success state', async t => {
  let attempts=0;
  const ui = await createUI(t, {route:'/en/account?tab=applications',handlers:{'GET /api/candidate/applications':() => ++attempts === 1 ? failure('internal_error',500) : ok({items:[application()],total:1,page:1,page_size:10})}});
  await until(() => ui.query('#account-content [data-retry]'));
  assert.equal(ui.query('.application-card'),null);
  ui.query('#account-content [data-retry]').click();
  await until(() => ui.query('.application-card'));
  assert.equal(attempts,2);
});
test('password mismatch blocks a request; wrong current password and success are distinct', async t => {
  let attempts=0;
  const ui = await createUI(t, {route:'/en/account?tab=security',handlers:{'POST /api/auth/change-password':() => ++attempts===1 ? failure('invalid_credentials',401) : attempts===2 ? failure('server_busy',503) : ok({ok:true})}});
  await until(() => ui.query('#password-form'));
  snapshot(ui,'public_account_security_en.html');
  ui.set('#password-form','current_password','Synthetic-current-password');
  ui.set('#password-form','new_password','Synthetic-new-password');
  ui.set('#password-form','confirm_password','Different-new-password');
  ui.submit('#password-form');
  assert.equal(ui.mutations().length,0);
  assert.ok(ui.text('#password-form [data-form-status]').includes('match'));
  ui.set('#password-form','confirm_password','Synthetic-new-password');
  ui.submit('#password-form');
  await until(() => ui.text('#password-form [data-form-status]').includes('current password is incorrect'));
  assert.equal(ui.query('#password-form .form-status.success'),null);
  assertMutation(ui.mutations()[0],'POST','/api/auth/change-password');
  assert.deepEqual(ui.mutations()[0].body,{current_password:'Synthetic-current-password',new_password:'Synthetic-new-password'});
  ui.submit('#password-form');
  await until(() => ui.text('#password-form [data-form-status]') === ui.window.AKBER_TRANSLATIONS.en.serverBusy);
  assert.equal(ui.query('#password-form .form-status.success'),null);
  assert.equal(ui.query('#password-form button[type=submit]').disabled,false);
  ui.submit('#password-form');
  await until(() => ui.query('#password-form .form-status.success'));
  assert.equal(ui.query('#password-form [name=current_password]').value,'');
  assert.equal(ui.query('#password-form [name=new_password]').value,'');
  assert.equal(ui.query('#password-form button[type=submit]').disabled,false);
});
test('guest vacancy view provides safe sign-in/register return links and no candidate requests', async t => {
  const ui = await createUI(t, {route:'/ru/jobs/synthetic-role',user:null});
  await until(() => ui.query('#apply-panel a.button'));
  snapshot(ui,'public_job_guest_ru.html');
  const signIn=new URL(ui.query('#apply-panel a.button').href);
  assert.equal(signIn.pathname,'/ru/login');
  assert.equal(signIn.searchParams.get('next'),'/ru/jobs/synthetic-role');
  assert.equal(new URL(ui.query('#apply-panel a.text-link').href).pathname,'/ru/register');
  assert.equal(ui.query('#application-form'),null);
  assert.equal(ui.requests.filter(request => request.path.startsWith('/api/candidate/')).length,0);
});
test('candidate must upload a résumé before applying and sees success only after API acceptance', async t => {
  const accepted=deferred();
  const ui = await createUI(t, {route:'/en/jobs/synthetic-role',handlers:{
    'POST /api/candidate/files':(request,data) => {data.profile.resume=clone(resume);return ok(resume,201);},
    'POST /api/candidate/applications':async (request,data) => {await accepted.promise;const result=application({message:request.body.message});data.applications.push(result);return ok(result,201);}
  }});
  await until(() => ui.query('#apply-panel [data-upload=resume]'));
  assert.equal(ui.query('#application-form'),null);
  ui.chooseFile('#apply-panel input[type=file]',new ui.window.File(['%PDF-1.4 Synthetic'],'Synthetic CV.pdf',{type:'application/pdf'}));
  ui.submit('#apply-panel [data-upload]');
  await until(() => ui.query('#application-form'));
  assert.equal(ui.query('.attached-resume a').getAttribute('href'),'/api/files/resume-test');
  snapshot(ui,'public_job_apply_en.html');
  ui.set('#application-form','message','This message is synthetic.');
  ui.submit('#application-form');
  assert.equal(ui.mutations().filter(request => request.path==='/api/candidate/applications').length,0,'consent is required before submission');
  ui.set('#application-form','consent',true);
  ui.submit('#application-form');
  await until(() => ui.mutations().some(request => request.path==='/api/candidate/applications'));
  const request=ui.mutations().find(item => item.path==='/api/candidate/applications');
  assertMutation(request,'POST','/api/candidate/applications');
  assert.deepEqual(request.body,{job_id:'job-test',message:'This message is synthetic.',consent:true});
  assert.equal(ui.query('.application-success'),null);
  assert.ok(ui.query('#application-form button[type=submit]').disabled);
  accepted.resolve();
  await until(() => ui.query('.application-success'));
  assert.equal(ui.query('.application-success a').getAttribute('href'),'/en/account?tab=applications');
  assert.ok(ui.text('.application-success').includes('application-test'));
});
test('an existing application renders its status instead of offering duplicate submission', async t => {
  const ui = await createUI(t, {route:'/ru/jobs/synthetic-role',profile:{resume:clone(resume)},applications:[application({status:'interview'})]});
  await until(() => ui.query('#apply-panel .status-badge'));
  assert.ok(ui.text('#apply-panel').includes('Собеседование'));
  assert.equal(ui.query('#application-form'),null);
  assert.equal(ui.query('#apply-panel a.button').getAttribute('href'),'/ru/account?tab=applications');
  assert.equal(ui.mutations().length,0);
});
test('server duplicate rejection preserves the form and offers application history without success', async t => {
  const ui = await createUI(t, {route:'/en/jobs/synthetic-role',profile:{resume:clone(resume)},handlers:{'POST /api/candidate/applications':() => failure('already_applied',409)}});
  await until(() => ui.query('#application-form'));
  ui.set('#application-form','consent',true);
  ui.submit('#application-form');
  await until(() => ui.query('#application-form .form-status.error a'));
  assert.equal(ui.query('.application-success'),null);
  assert.ok(ui.text('#application-form [data-form-status]').includes('already applied'));
  assert.equal(ui.query('#application-form .form-status.error a').getAttribute('href'),'/en/account?tab=applications');
  assert.equal(ui.query('#application-form button[type=submit]').disabled,false);
});
test('closed or missing vacancy receives a useful unavailable state instead of an application form', async t => {
  const ui = await createUI(t, {route:'/en/jobs/no-longer-available'});
  await until(() => ui.query('#main .empty-state'));
  assert.equal(ui.query('#apply-panel'),null);
  assert.equal(ui.query('#main .empty-state a').getAttribute('href'),'/en/jobs');
});
test('remote vacancy explicitly shows the localized applicant country requirement', async t => {
  const ui = await createUI(t, {route:'/en/jobs/synthetic-role',user:null,jobs:[{...clone(baseJob),remote_mode:'remote',country_code:'IN'}]});
  await until(() => ui.query('.overview-card'));
  const row=[...ui.document.querySelectorAll('.overview-card dl>div')].find(item => item.querySelector('dt').textContent==='Remote applicant location');
  assert.ok(row);
  assert.equal(row.querySelector('dd').textContent,'India');
  snapshot(ui,'public_job_remote_en.html');
});
test('administrator sessions do not load candidate private APIs or receive candidate forms', async t => {
  const ui = await createUI(t, {route:'/en/account',user:{...clone(candidate),role:'admin'}});
  assert.equal(ui.query('#main a.button').getAttribute('href'),'/admin');
  assert.equal(ui.query('#profile-form'),null);
  assert.equal(ui.requests.filter(request => request.path.startsWith('/api/candidate/')).length,0);
});
