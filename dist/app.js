'use strict';
(() => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const currentURL = new URL(location.href);
  const routeMatch = location.pathname.match(/^\/(ru|en)(?:\/|$)/);
  let preferred = 'ru';
  try { preferred = localStorage.getItem('akber_language') || 'ru'; } catch (_) { /* Preference storage is optional. */ }
  if (!['ru', 'en'].includes(preferred)) preferred = 'ru';
  if (!routeMatch && location.pathname === '/') {
    let saved;
    try { saved = localStorage.getItem('akber_language'); } catch (_) { /* Keep browser fallback. */ }
    const browserLanguage = (navigator.languages || [navigator.language]).find(item => /^(ru|en)(-|$)/i.test(item));
    const selected = ['ru','en'].includes(saved) ? saved : (browserLanguage ? browserLanguage.slice(0, 2).toLowerCase() : 'ru');
    location.replace('/' + selected + '/' + location.search + location.hash);
    return;
  }
  const lang = routeMatch ? routeMatch[1] : preferred;
  const t = key => window.AKBER_TRANSLATIONS[lang][key] || window.AKBER_TRANSLATIONS.en[key] || key;
  const enumText = (type, value) => window.AKBER_ENUMS[lang][type][value] || value || '';
  const path = routeMatch ? location.pathname.slice(3).replace(/\/+$/, '') || '/' : location.pathname;
  const url = (page = '/', query = '') => '/' + lang + (page === '/' ? '/' : page) + query;
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  const main = $('#main');
  const state = {user:null, csrf:null, config:null, meta:{cities:[],categories:[],employment_types:[],remote_modes:[]}, profile:null, configFailed:false};
  const number = value => new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-GB').format(value);
  const date = value => {
    if (!value || Number.isNaN(new Date(value).getTime())) return '';
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {day:'numeric',month:'short',year:'numeric'}).format(new Date(value));
  };
  const title = (value, property = 'title') => value[property + '_' + lang] || value[property + '_ru'] || value[property + '_en'] || '';
  function countryName(code) {
    if (!code || !/^[A-Z]{2}$/.test(code)) return '';
    try { return new Intl.DisplayNames([lang], {type:'region'}).of(code) || code; } catch (_) { return code; }
  }
  const jobLocation = job => [job.city, countryName(job.country_code)].filter(Boolean).join(', ');
  const fileURL = file => '/api/files/' + encodeURIComponent(file.id);
  const accountURL = tab => url('/account', tab ? '?tab=' + tab : '');
  const jobURL = job => url('/jobs/' + encodeURIComponent(job.slug));
  const nextQuery = () => '?next=' + encodeURIComponent(location.pathname + location.search);
  function saveLanguage(value) {
    try { localStorage.setItem('akber_language', value); } catch (_) { /* Cookies still retain the choice. */ }
    document.cookie = 'akber_language=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  }
  function safeNext() {
    const value = currentURL.searchParams.get('next');
    if (!value || !/^\/(ru|en)\//.test(value) || /[\\\r\n]/.test(value)) return accountURL();
    try { const parsed = new URL(value, location.origin); return parsed.origin === location.origin ? parsed.pathname + parsed.search + parsed.hash : accountURL(); } catch (_) { return accountURL(); }
  }
  class RequestError extends Error {
    constructor(message, code, status, fields) { super(message); this.code = code; this.status = status; this.fields = fields; }
  }
  async function api(endpoint, options = {}) {
    const method = options.method || 'GET';
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    let body = options.body;
    if (body && !(body instanceof FormData)) { headers.set('Content-Type', 'application/json'); body = JSON.stringify(body); }
    if (!['GET','HEAD'].includes(method) && state.csrf) headers.set('X-CSRF-Token', state.csrf);
    let response;
    try { response = await fetch(endpoint, {...options, method, headers, body, credentials:'same-origin', cache:'no-store'}); }
    catch (error) { if (error.name === 'AbortError') throw error; throw new RequestError(t('networkError'), 'network_error', 0); }
    let payload;
    try { payload = await response.json(); } catch (_) { payload = {}; }
    if (!response.ok) {
      const error = payload.error || {};
      throw new RequestError(error.message || t('unexpectedError'), error.code || 'request_failed', response.status, error.fields);
    }
    return payload;
  }
  function errorText(error) {
    const map = {
      invalid_credentials:'invalidLogin', invalid_login:'invalidLogin', email_exists:'emailTaken', email_taken:'emailTaken', email_in_use:'emailTaken',
      validation_error:'invalidInput', invalid_input:'invalidInput', server_busy:'serverBusy', rate_limited:'tooManyRequests', too_many_requests:'tooManyRequests',
      unauthorized:'sessionExpired', authentication_required:'sessionExpired', session_expired:'sessionExpired', not_authenticated:'sessionExpired',
      forbidden:'noPermission', admin_required:'noPermission', candidate_required:'noPermission', account_disabled:'accountDisabled', account_inactive:'accountDisabled',
      duplicate_application:'duplicateApplication', already_applied:'duplicateApplication', resume_required:'resumeMissing', resume_missing:'resumeMissing',
      job_unavailable:'jobUnavailable', job_closed:'jobUnavailable', file_in_use:'fileInUse', file_referenced:'fileInUse',
      consent_required:'consentRequired', invalid_current_password:'currentPasswordWrong', wrong_password:'currentPasswordWrong',
      weak_password:'passwordWeak', invalid_password:'passwordWeak', file_too_large:'fileTooLarge', invalid_file_type:'fileType',
      invalid_resume:'fileType', invalid_photo:'fileType', invalid_file_kind:'fileType', unsafe_document:'fileType',
      registration_disabled:'registrationClosed', csrf_failed:'refreshRequired', origin_rejected:'refreshRequired', job_not_found:'jobUnavailable', file_not_found:'fileUnavailable', application_not_found:'applicationUnavailable', storage_limit:'storageLimit', network_error:'networkError'
    };
    if (map[error.code]) return t(map[error.code]);
    if (error.status === 401) return t('sessionExpired');
    if (error.status === 422) return t('invalidInput');
    if (error.status === 429) return t('tooManyRequests');
    if (error.status === 403) return t('noPermission');
    return error.status === 0 ? t('networkError') : t('unexpectedError');
  }
  function setStatus(form, message, kind = 'error') {
    const box = $('[data-form-status]', form);
    if (!box) return;
    box.textContent = message;
    box.className = 'form-status ' + kind;
    box.hidden = !message;
    box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    if (message && kind === 'error') box.focus({preventScroll:true});
  }
  function busy(form, isBusy, text) {
    form.setAttribute('aria-busy', String(isBusy));
    $$('button[type="submit"]', form).forEach(button => {
      if (isBusy) { button.dataset.originalText = button.textContent; button.textContent = text || t('processing'); }
      else if (button.dataset.originalText) { button.textContent = button.dataset.originalText; delete button.dataset.originalText; }
      button.disabled = isBusy;
    });
  }
  function statusBox() { return '<div class="form-status" data-form-status tabindex="-1" aria-live="polite" hidden></div>'; }
  function loading(message = t('loading')) { return '<div class="loading-state" role="status"><span class="spinner" aria-hidden="true"></span><p>' + esc(message) + '</p></div>'; }
  function errorBlock(error) { return '<div class="empty-state error-state"><span class="empty-icon">' + icon('chat') + '</span><h3>' + t('loadErrorTitle') + '</h3><p>' + esc(errorText(error)) + '</p><button class="button button-outline" type="button" data-retry>' + t('retry') + '</button></div>'; }
  function mount(markup) { main.innerHTML = markup; main.setAttribute('aria-busy','false'); }
  function pageTitle(value) { document.title = value ? value + ' · AKBER IMPEX' : t('metaTitle'); }
  function sectionHeading(eyebrow, line1, line2, intro) { return '<div class="section-heading"><div><p class="eyebrow">' + t(eyebrow) + '</p><h2>' + t(line1) + (line2 ? '<br><span>' + t(line2) + '</span>' : '') + '</h2></div>' + (intro ? '<p class="section-intro">' + t(intro) + '</p>' : '') + '</div>'; }
  function breadcrumbs(items) { return '<nav class="breadcrumbs" aria-label="' + (lang === 'ru' ? 'Навигационная цепочка' : 'Breadcrumb') + '"><a href="' + url() + '">' + t('home') + '</a>' + items.map(item => '<span aria-hidden="true">/</span>' + (item.href ? '<a href="' + esc(item.href) + '">' + esc(item.label) + '</a>' : '<span aria-current="page">' + esc(item.label) + '</span>')).join('') + '</nav>'; }
  function companyLocation() {
    const city = state.config?.company?.city;
    if (!city) return t('moscow');
    // Translate only known company defaults; custom administrator text remains verbatim.
    const defaults = ['Москва, Россия', 'МОСКВА, РОССИЯ', 'Москва', 'Moscow, Russia', 'MOSCOW, RUSSIA', 'Moscow'];
    return defaults.includes(city) ? t('moscow') : city;
  }
  function contactLinks() {
    const company = state.config?.company || {};
    const links = [];
    if (company.contact_email) links.push('<a href="mailto:' + esc(company.contact_email) + '">' + esc(company.contact_email) + '</a>');
    if (company.contact_phone) links.push('<a href="tel:' + esc(company.contact_phone.replace(/[^\d+]/g,'')) + '">' + esc(company.contact_phone) + '</a>');
    return links.length ? '<div class="contact-links">' + links.join('') + '</div>' : '';
  }
  function renderChrome() {
    document.documentElement.lang = lang;
    $('#skip-link').textContent = t('skip');
    $('meta[name="description"]').content = t('metaDescription');
    const brand = '<svg class="brand-mark" aria-hidden="true"><use href="#i-brand"></use></svg><span class="brand-words"><strong>AKBER IMPEX</strong><span>' + t('brandSub') + '</span></span>';
    const links = [
      [url('/jobs'),t('navJobs'),path.startsWith('/jobs') || path.startsWith('/locations')],
      [url() + '#candidates',t('navCandidates'),false],
      [url('/employers'),t('navEmployers'),path === '/employers'],
      [url() + '#about',t('navAbout'),false]
    ];
    const navLinks = links.map(([href,label,active]) => '<a href="' + href + '"' + (active ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
    const accountLink = state.user?.role === 'admin' ? '/admin' : state.user ? accountURL() : url('/login');
    const accountLabel = state.user?.role === 'admin' ? t('openAdmin') : state.user ? t('navAccount') : t('signIn');
    $('#site-header').innerHTML = '<div class="container header-inner"><a class="brand" href="' + url() + '" aria-label="AKBER IMPEX — ' + t('home') + '">' + brand + '</a><nav class="desktop-nav" aria-label="' + (lang === 'ru' ? 'Основная навигация' : 'Main navigation') + '">' + navLinks + '</nav><div class="header-actions"><div class="language-switch" role="group" aria-label="' + t('language') + '"><button type="button" data-language="ru" aria-pressed="' + (lang === 'ru') + '" lang="ru">RU</button><span aria-hidden="true">/</span><button type="button" data-language="en" aria-pressed="' + (lang === 'en') + '" lang="en">EN</button></div><a class="button button-small account-link" href="' + accountLink + '">' + accountLabel + '</a><button class="menu-toggle" type="button" aria-label="' + t('menuOpen') + '" aria-expanded="false" aria-controls="mobile-nav">' + icon('menu') + '</button></div></div><nav class="mobile-nav" id="mobile-nav" aria-label="' + (lang === 'ru' ? 'Мобильная навигация' : 'Mobile navigation') + '" hidden>' + navLinks + '<a href="' + url() + '#contact">' + t('navContact') + '</a><a href="' + accountLink + '">' + accountLabel + '</a></nav>';
    $('#site-footer').innerHTML = '<div class="container"><div class="footer-top"><div class="footer-brand"><a class="brand" href="' + url() + '">' + brand + '</a><p>' + t('footerNote') + '</p></div><div class="footer-nav"><a href="' + url('/jobs') + '">' + t('navJobs') + '</a><a href="' + url('/employers') + '">' + t('navEmployers') + '</a><a href="' + accountLink + '">' + t('navAccount') + '</a><a href="' + url() + '#contact">' + t('navContact') + '</a></div><div class="footer-contact"><p>' + icon('pin') + esc(companyLocation()) + '</p>' + contactLinks() + '</div></div><div class="footer-bottom"><span>© ' + new Date().getFullYear() + ' AKBER IMPEX. ' + t('copyright') + '</span><div><a href="' + url('/privacy') + '">' + t('privacy') + '</a><a href="/admin">' + t('staffAccess') + '</a></div></div></div>';
    $$('[data-language]').forEach(button => button.addEventListener('click', () => {
      const nextLanguage = button.dataset.language;
      saveLanguage(nextLanguage);
      if (nextLanguage !== lang) {
        const nextURL = new URL(location.href);
        nextURL.pathname = '/' + nextLanguage + (path === '/' ? '/' : path);
        const onward = nextURL.searchParams.get('next');
        if (onward && /^\/(ru|en)\//.test(onward)) nextURL.searchParams.set('next', onward.replace(/^\/(ru|en)\//, '/' + nextLanguage + '/'));
        location.assign(nextURL.pathname + nextURL.search + nextURL.hash);
      }
    }));
    const menuButton = $('.menu-toggle');
    const mobileMenu = $('#mobile-nav');
    function closeMenu() { mobileMenu.hidden = true; menuButton.setAttribute('aria-expanded','false'); menuButton.setAttribute('aria-label', t('menuOpen')); }
    menuButton.addEventListener('click', () => { const open = mobileMenu.hidden; mobileMenu.hidden = !open; menuButton.setAttribute('aria-expanded', String(open)); menuButton.setAttribute('aria-label', t(open ? 'menuClose' : 'menuOpen')); });
    $$('a', mobileMenu).forEach(link => link.addEventListener('click', closeMenu));
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !mobileMenu.hidden) { closeMenu(); menuButton.focus(); } });
  }
  function confirmAction(heading, description, accept) {
    return new Promise(resolve => {
      const dialog = $('#confirm-dialog');
      $('#confirm-title').textContent = heading;
      $('#confirm-description').textContent = description;
      $('#confirm-cancel').textContent = t('cancel');
      $('#confirm-accept').textContent = accept || t('confirm');
      $('.dialog-icon',dialog).innerHTML = icon('document');
      dialog.returnValue = '';
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), {once:true});
      dialog.showModal();
      $('#confirm-cancel').focus();
    });
  }
  function inputField(name, label, value = '', options = {}) {
    return '<label class="field' + (options.wide ? ' field-wide' : '') + '"><span>' + esc(label) + (options.required ? ' <span class="required" aria-hidden="true">*</span>' : '') + '</span><input name="' + esc(name) + '" type="' + (options.type || 'text') + '" value="' + esc(value) + '"' + (options.placeholder ? ' placeholder="' + esc(options.placeholder) + '"' : '') + (options.autocomplete ? ' autocomplete="' + options.autocomplete + '"' : '') + (options.required ? ' required' : '') + (options.min ? ' minlength="' + options.min + '"' : '') + ' maxlength="' + (options.max || 255) + '"' + (options.readonly ? ' readonly' : '') + '>' + (options.hint ? '<span class="field-hint">' + esc(options.hint) + '</span>' : '') + '</label>';
  }
  function textareaField(name, label, value = '', options = {}) {
    return '<label class="field' + (options.wide ? ' field-wide' : '') + '"><span>' + esc(label) + (options.required ? ' <span class="required" aria-hidden="true">*</span>' : '') + '</span><textarea name="' + name + '" rows="' + (options.rows || 4) + '" maxlength="' + (options.max || 4000) + '"' + (options.required ? ' required' : '') + (options.min ? ' minlength="' + options.min + '"' : '') + (options.placeholder ? ' placeholder="' + esc(options.placeholder) + '"' : '') + '>' + esc(value) + '</textarea></label>';
  }
  function consent(key = 'consentText') { return '<label class="consent"><input type="checkbox" name="consent" required><span>' + t(key) + ' <a href="' + url('/privacy') + '" target="_blank" rel="noopener">' + t('consentLink') + '</a>.</span></label>'; }
  function enquiryForm(type) {
    const employer = type === 'employer';
    return '<form class="enquiry-form" data-enquiry="' + type + '"><div class="form-grid">' + inputField('name',employer ? t('contactPerson') : t('yourName'),state.user?.name || '',{required:true,min:2,max:120,autocomplete:'name',placeholder:t('namePlaceholder')}) + (employer ? inputField('company',t('company'),'',{required:true,min:2,max:180,autocomplete:'organization',placeholder:t('companyPlaceholder')}) : inputField('email',t('email'),state.user?.email || '',{required:true,type:'email',autocomplete:'email',max:254,placeholder:'name@example.com'})) + (employer ? inputField('email',t('email'),state.user?.email || '',{required:true,type:'email',autocomplete:'email',max:254,placeholder:'name@company.com'}) : '') + inputField('phone',t('phone') + ' · ' + t('optional'),'',{type:'tel',autocomplete:'tel',max:40,placeholder:t('phonePlaceholder')}) + inputField('city',t('cityRegion') + ' · ' + t('optional'),'',{autocomplete:'address-level2',max:120,placeholder:t('cityPlaceholder')}) + (employer ? inputField('role',t('soughtRole'),'',{required:true,min:2,max:180,wide:true}) : '') + textareaField('message',employer ? t('requirements') : t('yourMessage'),'',{required:true,min:10,wide:true,placeholder:t(employer ? 'requirementsPlaceholder' : 'messagePlaceholder')}) + '</div>' + consent() + statusBox() + '<div class="form-submit"><button class="button" type="submit">' + t(employer ? 'submitEnquiry' : 'sendMessage') + '</button><span class="field-hint">' + t('requiredNote') + '</span></div></form>';
  }
  function bindEnquiries() {
    $$('[data-enquiry]').forEach(form => form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const values = Object.fromEntries(new FormData(form));
      busy(form,true); setStatus(form,'');
      try {
        const response = await api('/api/enquiries',{method:'POST',body:{type:form.dataset.enquiry,name:values.name.trim(),company:values.company || '',email:values.email.trim(),phone:values.phone || '',role:values.role || '',city:values.city || '',message:values.message.trim(),consent:values.consent === 'on'}});
        form.reset();
        setStatus(form,t(form.dataset.enquiry === 'employer' ? 'enquirySaved' : 'contactSaved') + ' ' + t('enquiryReference') + ': ' + response.id,'success');
        $('[data-form-status]',form).focus();
      } catch(error) { setStatus(form,errorText(error)); }
      finally { busy(form,false); }
    }));
  }
  function salary(job) {
    const amount = value => new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-GB',{style:'currency',currency:['RUB','USD','EUR','INR'].includes(job.currency) ? job.currency : 'RUB',maximumFractionDigits:0}).format(value);
    if (job.salary_min != null && job.salary_max != null) return job.salary_min === job.salary_max ? amount(job.salary_min) : amount(job.salary_min) + ' – ' + amount(job.salary_max);
    if (job.salary_min != null) return t('from') + ' ' + amount(job.salary_min);
    if (job.salary_max != null) return t('upTo') + ' ' + amount(job.salary_max);
    return t('salaryDiscussed');
  }
  function jobCard(job) {
    const description = title(job,'description').replace(/\s+/g,' ').trim();
    return '<article class="job-card"><div class="job-card-top"><span class="job-category">' + icon('briefcase') + esc(enumText('category',job.category)) + '</span><span class="job-format">' + esc(enumText('mode',job.remote_mode)) + '</span></div><h3><a href="' + jobURL(job) + '">' + esc(title(job)) + '</a></h3><div class="job-meta"><span>' + icon('pin') + esc(jobLocation(job)) + '</span><span>' + icon('clock') + esc(enumText('employment',job.employment_type)) + '</span></div><p class="job-salary">' + esc(salary(job)) + '</p><p class="job-card-description">' + esc(description.length > 150 ? description.slice(0,147) + '…' : description) + '</p><a class="button button-outline" href="' + jobURL(job) + '">' + t('details') + '</a></article>';
  }
  function options(items, selected, emptyLabel, label = value => value, value = item => item) {
    const result = ['<option value="">' + esc(emptyLabel) + '</option>'];
    items.forEach(item => result.push('<option value="' + esc(value(item)) + '"' + (value(item) === selected ? ' selected' : '') + '>' + esc(label(item)) + '</option>'));
    if (selected && !items.some(item => value(item) === selected)) result.push('<option value="' + esc(selected) + '" selected>' + esc(selected) + '</option>');
    return result.join('');
  }
  function searchForm(params = new URLSearchParams(), expanded = false, fixedCity = null) {
    return '<form class="job-search' + (expanded ? ' expanded-search' : '') + '" id="job-search" role="search"><label class="search-role">' + t('searchRole') + '<div class="input-icon">' + icon('search') + '<input type="search" name="q" maxlength="180" value="' + esc(params.get('q') || '') + '" placeholder="' + t('searchPlaceholder') + '" autocomplete="off"></div></label><label>' + t('city') + '<select name="city"' + (fixedCity ? ' disabled' : '') + '>' + options(state.meta.cities, fixedCity || params.get('city'),t('allCities'),item => item.name,item => item.name) + '</select></label><label>' + t('category') + '<select name="category">' + options(state.meta.categories,params.get('category'),t('allCategories'),item => enumText('category',item)) + '</select></label><button class="button search-submit" type="submit">' + t('search') + '</button>' + (expanded ? '<div class="secondary-filters"><label>' + t('employmentType') + '<select name="employment_type">' + options(['full_time','part_time','contract','temporary'],params.get('employment_type'),t('anyEmployment'),item => enumText('employment',item)) + '</select></label><label>' + t('remoteMode') + '<select name="remote_mode">' + options(['onsite','hybrid','remote'],params.get('remote_mode'),t('anyMode'),item => enumText('mode',item)) + '</select></label><button class="inline-button" type="button" data-reset-jobs>' + t('resetFilters') + '</button></div>' : '') + '</form>';
  }
  function emptyJobs(filtered = false) {
    return '<div class="empty-state"><span class="empty-icon">' + icon('compass') + '</span><h3>' + t(filtered ? 'emptyFilterTitle' : 'emptyJobsTitle') + '</h3><p>' + t(filtered ? 'emptyFilterText' : 'emptyJobsText') + '</p>' + (filtered ? '<button type="button" class="button button-outline" data-reset-jobs>' + t('clearSearch') + '</button>' : '<a class="button button-outline" href="' + (state.user ? accountURL() : url('/register')) + '">' + t('signUp') + '</a>') + '</div>';
  }
  function citiesMarkup() {
    return state.meta.cities.length ? '<div class="city-directory"><div><h3>' + t('directionsTitle') + '</h3><p>' + t('directionsText') + '</p></div><div class="city-links">' + state.meta.cities.map(city => '<a href="' + url('/locations/' + encodeURIComponent(city.slug)) + '">' + icon('pin') + esc(city.name) + '<span>' + number(city.count) + '</span></a>').join('') + '</div></div>' : '';
  }
  function recruitmentCard() { return '<div class="recruitment-card"><div class="card-top">' + icon('building') + t('recruitLabel') + '</div>' + [1,2,3].map(item => '<div class="recruitment-step"><h3>' + t('recruitment' + item + 'Title') + '</h3><p>' + t('recruitment' + item + 'Text') + '</p></div>').join('') + '</div>'; }
  async function homePage() {
    pageTitle();
    mount('<section class="hero container" aria-labelledby="hero-title"><div class="hero-copy"><p class="eyebrow"><span class="eyebrow-line"></span>' + t('heroEyebrow') + '</p><h1 id="hero-title">' + t('heroLine1') + '<br><span>' + t('heroLine2') + '</span></h1><p class="hero-description">' + t('heroDescription') + '</p><div class="hero-actions"><a class="button" href="' + url('/jobs') + '">' + t('findJob') + '</a><a class="text-link" href="' + url('/employers') + '">' + t('lookingStaff') + '</a></div><div class="hero-bottom"><span class="hero-bottom-icon">' + icon('people') + '</span><p>' + t('heroNote1') + '<br><strong>' + t('heroNote2') + '</strong></p></div></div><div class="hero-visual"><div class="hero-image-wrap"><img class="hero-image" src="/assets/recruitment-handshake.jpg" alt="' + t('photoAlt') + '" width="2400" height="1350" fetchpriority="high"><span class="photo-location">' + icon('pin') + esc(companyLocation()) + '</span><div class="photo-caption"><span>' + t('photoCaption') + '</span><p>' + t('photoLine1') + '<br>' + t('photoLine2') + '</p></div></div><div class="hero-note"><span class="note-icon">' + icon('briefcase') + '</span><p>' + t('photoNote1') + '<br><strong>' + t('photoNote2') + '</strong></p></div><div class="visual-corner" aria-hidden="true"></div></div></section><div class="principles container">' + [1,2,3].map(item => '<p>' + icon('check') + t('principle' + item) + '</p>').join('') + '</div><section class="jobs section-pad" id="jobs"><div class="container">' + sectionHeading('jobsEyebrow','jobsTitle','jobsTitle2','jobsIntro') + searchForm() + '<div id="home-jobs" class="home-jobs">' + loading(t('loadingJobs')) + '</div><div class="jobs-bottom"><a class="text-link" href="' + url('/jobs') + '">' + t('viewAllJobs') + '</a></div>' + citiesMarkup() + '</div></section><section class="candidates section-pad" id="candidates"><div class="container">' + sectionHeading('candidateEyebrow','candidateTitle1','candidateTitle2','candidateIntro') + '<div class="candidate-grid">' + [['compass','career'],['document','resumeService'],['chat','interview']].map(([symbol,key]) => '<article><span class="service-icon">' + icon(symbol) + '</span><h3>' + t(key + 'Title') + '</h3><p>' + t(key + 'Text') + '</p></article>').join('') + '</div><div class="section-cta"><a class="button button-outline" href="' + (state.user ? accountURL() : url('/register')) + '">' + t('candidateCTA') + '</a></div></div></section><section class="employers section-pad" id="employers"><div class="container employer-grid"><div class="employer-copy"><p class="eyebrow">' + t('employerEyebrow') + '</p><h2>' + t('employerTitle1') + '<br><span>' + t('employerTitle2') + '</span></h2><p>' + t('employerIntro') + '</p><a class="button button-lime" href="' + url('/employers') + '">' + t('employerCTA') + '</a></div>' + recruitmentCard() + '</div></section><section class="about section-pad" id="about"><div class="container about-grid"><div><p class="eyebrow">' + t('aboutEyebrow') + '</p><h2>' + t('aboutTitle1') + '<br>' + t('aboutTitle2') + '</h2><div class="about-signature"><svg class="brand-mark" aria-hidden="true"><use href="#i-brand"></use></svg>AKBER IMPEX</div></div><div class="about-copy"><p>' + t('aboutText1') + '</p><p>' + t('aboutText2') + '</p><div class="about-meta"><span>' + icon('pin') + esc(companyLocation()) + '</span><span>RU / EN</span></div></div></div></section><section class="process section-pad"><div class="container">' + sectionHeading('processEyebrow','processTitle1','processTitle2','processIntro') + '<ol class="process-grid">' + ['people','document','search','chat'].map((symbol,index) => '<li><span class="process-icon">' + icon(symbol) + '</span><h3><span class="step-number">0' + (index + 1) + '</span> ' + t('step' + (index + 1) + 'Title') + '</h3><p>' + t('step' + (index + 1) + 'Text') + '</p></li>').join('') + '</ol></div></section><section class="faq section-pad"><div class="container faq-grid"><div><p class="eyebrow">' + t('faqEyebrow') + '</p><h2>' + t('faqTitle') + '</h2><p class="faq-intro">' + t('faqIntro') + '</p></div><div class="faq-list">' + [1,2,3,4].map(item => '<details><summary>' + t('faq' + item + 'Q') + icon('plus') + '</summary><p>' + t('faq' + item + 'A') + '</p></details>').join('') + '</div></div></section><section class="contact container" id="contact"><div class="contact-panel"><div class="contact-copy"><p class="eyebrow">' + t('contactEyebrow') + '</p><h2>' + t('contactTitle1') + '<br>' + t('contactTitle2') + '</h2><p>' + t('contactIntro') + '</p>' + contactLinks() + '</div>' + enquiryForm('general') + '</div><p class="photo-credit">' + t('photoCredit') + '</p></section>');
    $('#job-search').addEventListener('submit',event => { event.preventDefault(); const params = new URLSearchParams(); for(const [key,value] of new FormData(event.currentTarget)) if(value.trim()) params.set(key,value.trim()); location.assign(url('/jobs',params.size ? '?' + params.toString() : '')); });
    bindEnquiries();
    async function loadPreview() {
      const container = $('#home-jobs'); container.innerHTML = loading(t('loadingJobs'));
      try { const data = await api('/api/jobs?page_size=6'); container.innerHTML = data.items.length ? '<div class="job-grid">' + data.items.map(jobCard).join('') + '</div>' : emptyJobs(); }
      catch(error) { container.innerHTML = errorBlock(error); $('[data-retry]',container).addEventListener('click',loadPreview); }
    }
    await loadPreview();
  }
  function pagination(data, attribute = 'data-page') {
    const totalPages = Math.max(1,Math.ceil(data.total / data.page_size));
    if (totalPages <= 1) return '';
    return '<nav class="pagination" aria-label="' + (lang === 'ru' ? 'Страницы результатов' : 'Result pages') + '"><button class="button button-outline button-small" type="button" ' + attribute + '="' + (data.page - 1) + '"' + (data.page <= 1 ? ' disabled' : '') + '>' + t('previous') + '</button><span>' + t('page') + ' ' + number(data.page) + ' ' + t('of') + ' ' + number(totalPages) + '</span><button class="button button-outline button-small" type="button" ' + attribute + '="' + (data.page + 1) + '"' + (data.page >= totalPages ? ' disabled' : '') + '>' + t('next') + '</button></nav>';
  }
  async function jobsPage(citySlug) {
    const city = citySlug ? state.meta.cities.find(item => item.slug === citySlug) : null;
    if (citySlug && state.metaFailed) { mount('<section class="container section-pad">' + errorBlock(new RequestError('','network_error',0)) + '</section>'); $('[data-retry]').addEventListener('click',() => location.reload()); return; }
    if (citySlug && !city) { notFound(); return; }
    const pageHeading = city ? t('jobsIn') + city.name : t('jobsPageTitle');
    pageTitle(pageHeading);
    let params = new URLSearchParams(location.search);
    if (city) params.set('city',city.name);
    mount('<section class="page-intro container">' + breadcrumbs(city ? [{label:t('navJobs'),href:url('/jobs')},{label:city.name}] : [{label:t('navJobs')}]) + '<p class="eyebrow">' + t('jobsEyebrow') + '</p><h1>' + esc(pageHeading) + '</h1><p class="page-description">' + t('jobsPageIntro') + '</p></section><section class="job-list-section"><div class="container">' + searchForm(params,true,city?.name) + '<div class="results-bar"><p id="results-count" role="status" aria-live="polite"></p></div><div id="job-results">' + loading(t('loadingJobs')) + '</div>' + citiesMarkup() + '</div></section>');
    const form = $('#job-search');
    let controller;
    async function loadJobs(scroll = false) {
      if (controller) controller.abort();
      controller = new AbortController();
      const container = $('#job-results');
      container.innerHTML = loading(t('loadingJobs'));
      $('#results-count').textContent = '';
      const apiParams = new URLSearchParams(params);
      apiParams.set('page_size','12');
      try {
        const data = await api('/api/jobs?' + apiParams.toString(),{signal:controller.signal});
        $('#results-count').textContent = t('results') + ': ' + number(data.total);
        const filtered = ['q','city','category','employment_type','remote_mode'].some(key => !!params.get(key));
        container.innerHTML = (data.items.length ? '<div class="job-grid">' + data.items.map(jobCard).join('') + '</div>' : emptyJobs(filtered)) + pagination(data);
        $$('[data-page]',container).forEach(button => button.addEventListener('click', () => { params.set('page',button.dataset.page); updateAddress(); loadJobs(true); }));
        $$('[data-reset-jobs]',container).forEach(button => button.addEventListener('click', resetJobs));
        if (scroll) $('#results-count').scrollIntoView({behavior:'smooth',block:'center'});
      } catch(error) { if(error.name === 'AbortError') return; container.innerHTML = errorBlock(error); $('[data-retry]',container).addEventListener('click',() => loadJobs()); }
    }
    function updateAddress() {
      const browserParams = new URLSearchParams(params);
      if (city) browserParams.delete('city');
      history.replaceState({},'',location.pathname + (browserParams.size ? '?' + browserParams : ''));
    }
    function resetJobs() { form.reset(); $$('input,select',form).forEach(input => { if (!input.disabled) input.value = ''; }); params = new URLSearchParams(); if(city) params.set('city',city.name); updateAddress(); loadJobs(); }
    form.addEventListener('submit',event => { event.preventDefault(); params = new URLSearchParams(); for(const [key,value] of new FormData(form)) if(value.trim()) params.set(key,value.trim()); if(city) params.set('city',city.name); updateAddress(); loadJobs(); });
    $('[data-reset-jobs]',form).addEventListener('click',resetJobs);
    await loadJobs();
  }
  function uploadForm(kind, compact = false) {
    return '<form class="upload-form' + (compact ? ' compact-upload' : '') + '" data-upload="' + kind + '"><label class="field"><span>' + t(kind === 'resume' ? 'resume' : 'photo') + '</span><input type="file" name="file" accept="' + (kind === 'resume' ? '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document' : '.jpg,.jpeg,.png,image/jpeg,image/png') + '" required><span class="field-hint">' + t(kind === 'resume' ? 'resumeHint' : 'photoHint') + '</span></label>' + statusBox() + '<button class="button button-outline button-small" type="submit">' + t('upload') + '</button></form>';
  }
  function bindUpload(form, onComplete) {
    form.addEventListener('submit',async event => {
      event.preventDefault();
      const file = $('input[type="file"]',form).files[0];
      const kind = form.dataset.upload;
      const maxMB = state.config?.application_uploads?.[kind + '_max_mb'] || (kind === 'resume' ? 8 : 2);
      setStatus(form,'');
      if (!file) { setStatus(form,t('fileRequired')); return; }
      if (file.size > maxMB * 1024 * 1024) { setStatus(form,t('fileTooLarge') + ' ' + t(kind === 'resume' ? 'resumeHint' : 'photoHint')); return; }
      if (!(kind === 'resume' ? /\.(pdf|docx)$/i : /\.(png|jpe?g)$/i).test(file.name)) { setStatus(form,t('fileType')); return; }
      const body = new FormData(); body.set('kind',kind); body.set('file',file);
      busy(form,true,t('uploading'));
      try { const uploaded = await api('/api/candidate/files',{method:'POST',body}); if (state.profile) state.profile[kind] = uploaded; setStatus(form,t('uploaded'),'success'); form.reset(); if(onComplete) await onComplete(uploaded); }
      catch(error) { setStatus(form,errorText(error)); }
      finally { busy(form,false); }
    });
  }
  async function jobPage(slug) {
    mount('<section class="container section-pad">' + loading(t('loadingJobs')) + '</section>');
    let job;
    try { job = await api('/api/jobs/' + encodeURIComponent(slug)); }
    catch(error) {
      if (error.status === 404) { pageTitle(t('jobGoneTitle')); mount('<section class="container section-pad"><div class="empty-state"><span class="empty-icon">' + icon('briefcase') + '</span><h1>' + t('jobGoneTitle') + '</h1><p>' + t('jobGoneText') + '</p><a class="button" href="' + url('/jobs') + '">' + t('allJobs') + '</a></div></section>'); }
      else { mount('<section class="container section-pad">' + errorBlock(error) + '</section>'); $('[data-retry]').addEventListener('click',() => jobPage(slug)); }
      return;
    }
    pageTitle(title(job));
    mount('<section class="container job-detail-header">' + breadcrumbs([{label:t('navJobs'),href:url('/jobs')},{label:title(job)}]) + '<div class="detail-heading"><div><p class="eyebrow">' + esc(enumText('category',job.category)) + '</p><h1>' + esc(title(job)) + '</h1><div class="job-meta"><span>' + icon('pin') + esc(jobLocation(job)) + '</span><span>' + icon('clock') + esc(enumText('employment',job.employment_type)) + '</span><span>' + icon('briefcase') + esc(enumText('mode',job.remote_mode)) + '</span></div></div><div class="detail-salary">' + esc(salary(job)) + '</div></div></section><section class="container job-detail-layout"><div class="job-detail-body"><article class="content-card"><h2>' + t('jobDescription') + '</h2><div class="prose plain-text">' + esc(title(job,'description')) + '</div>' + (title(job,'requirements') ? '<h2>' + t('jobRequirements') + '</h2><div class="prose plain-text">' + esc(title(job,'requirements')) + '</div>' : '') + '</article><div class="detail-actions"><a class="text-link" href="' + url('/jobs') + '">' + t('backJobs') + '</a><button class="inline-button" type="button" id="print-job">' + t('printJob') + '</button></div></div><aside class="job-detail-aside"><div class="overview-card"><h2>' + t('jobOverview') + '</h2><dl><div><dt>' + t('city') + '</dt><dd>' + esc(jobLocation(job)) + '</dd></div><div><dt>' + t('employmentType') + '</dt><dd>' + esc(enumText('employment',job.employment_type)) + '</dd></div><div><dt>' + t('remoteMode') + '</dt><dd>' + esc(enumText('mode',job.remote_mode)) + '</dd></div>' + (job.remote_mode === 'remote' && countryName(job.country_code) ? '<div><dt>' + t('remoteApplicants') + '</dt><dd>' + esc(countryName(job.country_code)) + '</dd></div>' : '') + '<div><dt>' + t('published') + '</dt><dd>' + date(job.created_at) + '</dd></div>' + (job.valid_until ? '<div><dt>' + t('closingDate') + '</dt><dd>' + date(job.valid_until) + '</dd></div>' : '') + '</dl></div><div class="apply-panel" id="apply-panel">' + loading() + '</div></aside></section>');
    $('#print-job').addEventListener('click',() => window.print());
    await renderApply(job);
  }
  async function renderApply(job) {
    const panel = $('#apply-panel');
    if (!state.user) {
      panel.innerHTML = '<span class="service-icon">' + icon('document') + '</span><h2>' + t('signInToApply') + '</h2><p>' + t('registerToApply') + '</p><a class="button" href="' + url('/login',nextQuery()) + '">' + t('signIn') + '</a><a class="text-link" href="' + url('/register',nextQuery()) + '">' + t('signUp') + '</a>';
      return;
    }
    if (state.user.role === 'admin') { panel.innerHTML = '<h2>' + t('applyTitle') + '</h2><p>' + t('recruiterApply') + '</p><a class="button" href="/admin">' + t('openAdmin') + '</a>'; return; }
    try {
      const [profileResult,applicationsResult] = await Promise.allSettled([api('/api/candidate/profile'),api('/api/candidate/applications?page_size=50')]);
      if (profileResult.status === 'rejected') throw profileResult.reason;
      state.profile = profileResult.value;
      const existing = applicationsResult.status === 'fulfilled' ? applicationsResult.value.items.find(item => item.job_id === job.id) : null;
      if (existing) { panel.innerHTML = '<span class="service-icon">' + icon('check') + '</span><h2>' + t('alreadyApplied') + '</h2><p><span class="status-badge status-' + esc(existing.status) + '">' + esc(enumText('status',existing.status)) + '</span></p><a class="button button-outline" href="' + accountURL('applications') + '">' + t('viewApplications') + '</a>'; return; }
      drawApplyForm();
    } catch(error) { panel.innerHTML = errorBlock(error); $('[data-retry]',panel).addEventListener('click',() => renderApply(job)); }
    function drawApplyForm() {
      const resume = state.profile.resume;
      panel.innerHTML = '<h2>' + t('applyTitle') + '</h2><p>' + t('applyIntro') + '</p>' + (resume ? '<div class="attached-resume">' + icon('document') + '<div><a href="' + fileURL(resume) + '">' + esc(resume.filename) + '</a><span>' + t('resumeAttached') + '</span></div></div><form id="application-form">' + textareaField('message',t('applyMessage') + ' · ' + t('optional'),'',{placeholder:t('applyPlaceholder')}) + consent('applyConsent') + statusBox() + '<button class="button" type="submit">' + t('apply') + '</button></form>' : '<p class="notice">' + t('uploadRequired') + '</p>' + uploadForm('resume',true)) + '<a class="subtle-link" href="' + accountURL() + '">' + t('profileTab') + '</a>';
      if (!resume) { bindUpload($('[data-upload]',panel),async () => drawApplyForm()); return; }
      const form = $('#application-form');
      form.addEventListener('submit',async event => {
        event.preventDefault(); if (!form.reportValidity()) return;
        busy(form,true); setStatus(form,'');
        try {
          const application = await api('/api/candidate/applications',{method:'POST',body:{job_id:job.id,message:form.elements.message.value.trim(),consent:form.elements.consent.checked}});
          panel.innerHTML = '<div class="application-success" role="status"><span class="service-icon">' + icon('check') + '</span><h2>' + t('applySuccess') + '</h2><p class="reference">' + t('applicationReference') + ': <span>' + esc(application.id) + '</span></p><a class="button" href="' + accountURL('applications') + '">' + t('viewApplications') + '</a></div>';
        } catch(error) { setStatus(form,errorText(error)); if (error.code === 'duplicate_application' || error.code === 'already_applied') { const link = document.createElement('a'); link.className = 'text-link'; link.href = accountURL('applications'); link.textContent = t('viewApplications'); $('[data-form-status]',form).append(' ',link); } }
        finally { busy(form,false); }
      });
    }
  }
  function authPage(register = false) {
    pageTitle(t(register ? 'registerTitle' : 'loginTitle'));
    if (state.user) { mount('<section class="container section-pad"><div class="empty-state"><span class="empty-icon">' + icon('people') + '</span><h1>' + t('alreadySignedIn') + '</h1><p>' + esc(state.user.name) + '</p><a class="button" href="' + (state.user.role === 'admin' ? '/admin' : safeNext()) + '">' + t(state.user.role === 'admin' ? 'openAdmin' : 'openAccount') + '</a></div></section>'); return; }
    const disabled = register && state.config?.registration_enabled === false;
    mount('<section class="auth-section container"><aside class="auth-story"><a class="eyebrow" href="' + url() + '">AKBER IMPEX</a><h1>' + t(register ? 'registerTitle' : 'loginTitle') + '</h1><p>' + t(register ? 'registerIntro' : 'loginIntro') + '</p><div class="auth-story-art" aria-hidden="true"><span>' + icon('compass') + '</span><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div></div><div class="auth-footnote">' + icon('document') + '<p>' + t('documentsIntro') + '</p></div></aside><div class="auth-card"><p class="eyebrow">' + t(register ? 'registerEyebrow' : 'loginEyebrow') + '</p><h2>' + t(register ? 'signUp' : 'signIn') + '</h2>' + (disabled ? '<div class="notice">' + t('registrationClosed') + '</div><a class="button" href="' + url() + '#contact">' + t('contactUs') + '</a>' : '<form id="auth-form">' + (register ? inputField('name',t('yourName'),'',{required:true,min:2,max:120,autocomplete:'name',placeholder:t('namePlaceholder')}) : '') + inputField('email',t('email'),'',{required:true,type:'email',max:254,autocomplete:'email',placeholder:'name@example.com'}) + inputField('password',t('password'),'',{required:true,type:'password',min:register ? 12 : undefined,max:128,autocomplete:register ? 'new-password' : 'current-password',hint:register ? t('passwordHelp') : undefined}) + (register ? inputField('confirm_password',t('confirmPassword'),'',{required:true,type:'password',min:12,max:128,autocomplete:'new-password'}) + consent('registerConsent') : '') + statusBox() + '<button class="button" type="submit">' + t(register ? 'signUp' : 'signIn') + '</button></form>') + '<p class="auth-switch">' + t(register ? 'haveAccount' : 'noAccount') + ' <a class="text-link" href="' + url(register ? '/login' : '/register',currentURL.searchParams.get('next') ? '?next=' + encodeURIComponent(safeNext()) : '') + '">' + t(register ? 'signIn' : 'signUp') + '</a></p>' + (!register ? '<div class="login-assistance"><p>' + t('loginAssistance') + '</p><a class="subtle-link" href="' + url() + '#contact">' + t('contactUs') + '</a></div>' : '') + '</div></section>');
    if (disabled) return;
    const form = $('#auth-form');
    form.addEventListener('submit',async event => {
      event.preventDefault(); if (!form.reportValidity()) return;
      const values = Object.fromEntries(new FormData(form));
      if (register && values.password !== values.confirm_password) { setStatus(form,t('passwordMismatch')); return; }
      busy(form,true,t(register ? 'registering' : 'signingIn')); setStatus(form,'');
      try {
        const response = await api('/api/auth/' + (register ? 'register' : 'login'),{method:'POST',body:register ? {name:values.name.trim(),email:values.email.trim(),password:values.password,preferred_language:lang,consent:values.consent === 'on'} : {email:values.email.trim(),password:values.password}});
        state.user = response.user; state.csrf = response.csrf_token;
        saveLanguage(lang);
        location.assign(state.user.role === 'admin' ? '/admin' : safeNext());
      } catch(error) { setStatus(form,errorText(error)); }
      finally { busy(form,false); }
    });
  }
  async function accountPage() {
    pageTitle(t('account'));
    if (!state.user) { mount('<section class="container section-pad"><div class="empty-state"><span class="empty-icon">' + icon('people') + '</span><h1>' + t('loginRequired') + '</h1><p>' + t('loginRequiredText') + '</p><div class="empty-actions"><a class="button" href="' + url('/login',nextQuery()) + '">' + t('signIn') + '</a><a class="button button-outline" href="' + url('/register',nextQuery()) + '">' + t('signUp') + '</a></div></div></section>'); return; }
    if (state.user.role === 'admin') { mount('<section class="container section-pad"><div class="empty-state"><span class="empty-icon">' + icon('building') + '</span><h1>' + t('alreadySignedIn') + '</h1><p>' + esc(state.user.name) + '</p><a class="button" href="/admin">' + t('openAdmin') + '</a></div></section>'); return; }
    let tab = currentURL.searchParams.get('tab') || 'profile';
    if (!['profile','applications','security'].includes(tab)) tab = 'profile';
    mount('<section class="account-heading container">' + breadcrumbs([{label:t('account')}]) + '<div><div><p class="eyebrow">' + t('accountEyebrow') + '</p><h1>' + t('hello') + ', <span id="account-name">' + esc(state.user.name.split(' ')[0]) + '</span>.</h1><p>' + t('accountIntro') + '</p></div><button class="button button-outline button-small" type="button" id="logout-button">' + t('signOut') + '</button></div><div id="account-global-status" class="form-status" role="alert" hidden></div></section><section class="container account-layout"><nav class="account-nav" aria-label="' + t('account') + '">' + [['profile','people','profileTab'],['applications','briefcase','applicationsTab'],['security','document','securityTab']].map(([value,symbol,label]) => '<a href="' + accountURL(value) + '"' + (value === tab ? ' aria-current="page"' : '') + '>' + icon(symbol) + t(label) + '</a>').join('') + '<a class="account-find" href="' + url('/jobs') + '">' + icon('search') + t('findJob') + '</a></nav><div class="account-content" id="account-content">' + loading(t('loadingProfile')) + '</div></section>');
    $('#logout-button').addEventListener('click',async event => {
      const button = event.currentTarget; button.disabled = true;
      try { await api('/api/auth/logout',{method:'POST'}); location.assign(url('/login')); }
      catch(error) { const box = $('#account-global-status'); box.hidden = false; box.className = 'form-status error'; box.textContent = errorText(error); button.disabled = false; }
    });
    if (tab === 'security') { securityPanel(); return; }
    if (tab === 'applications') { await applicationsPanel(); return; }
    async function loadProfile() {
      const content = $('#account-content'); content.innerHTML = loading(t('loadingProfile'));
      try { state.profile = await api('/api/candidate/profile'); profilePanel(); }
      catch(error) { content.innerHTML = errorBlock(error); $('[data-retry]',content).addEventListener('click',loadProfile); }
    }
    await loadProfile();
  }
  function profilePanel() {
    const profile = state.profile;
    $('#account-content').innerHTML = '<div class="content-card profile-card"><div class="card-heading"><div><p class="eyebrow">' + t('profileTab') + '</p><h2>' + t('profileTitle') + '</h2><p>' + t('profileIntro') + '</p></div><span class="profile-avatar">' + (profile.photo ? '<img src="' + fileURL(profile.photo) + '" alt="' + esc(profile.name) + '">' : esc((profile.name || 'A').slice(0,1).toUpperCase())) + '</span></div><form id="profile-form"><div class="form-grid">' + inputField('name',t('yourName'),profile.name,{required:true,min:2,max:120,autocomplete:'name'}) + inputField('email',t('email'),profile.email,{readonly:true,type:'email',hint:t('emailReadOnly')}) + inputField('phone',t('phone'),profile.phone,{type:'tel',max:40,autocomplete:'tel'}) + inputField('city',t('cityRegion'),profile.city,{max:120,autocomplete:'address-level2'}) + inputField('headline',t('headline'),profile.headline,{max:180,wide:true,placeholder:t('headlinePlaceholder')}) + textareaField('experience',t('experience'),profile.experience,{max:5000,wide:true,placeholder:t('experiencePlaceholder'),rows:5}) + textareaField('skills',t('skills'),profile.skills,{max:2000,wide:true,placeholder:t('skillsPlaceholder'),rows:3}) + '<label class="field"><span>' + t('preferredLanguage') + '</span><select name="preferred_language"><option value="ru"' + (profile.preferred_language === 'ru' ? ' selected' : '') + '>Русский</option><option value="en"' + (profile.preferred_language === 'en' ? ' selected' : '') + '>English</option></select></label></div>' + statusBox() + '<div class="form-submit"><button class="button" type="submit">' + t('saveProfile') + '</button></div></form></div><section class="documents-section"><div class="card-heading"><div><h2>' + t('documents') + '</h2><p>' + t('documentsIntro') + '</p></div></div><div class="document-grid"><div class="document-card" id="document-resume"></div><div class="document-card" id="document-photo"></div></div><p class="document-retention">' + t('resumeUsed') + '</p></section>';
    const form = $('#profile-form');
    form.addEventListener('submit',async event => {
      event.preventDefault(); if(!form.reportValidity()) return;
      const values = Object.fromEntries(new FormData(form));
      delete values.email;
      busy(form,true,t('saving')); setStatus(form,'');
      try {
        state.profile = await api('/api/candidate/profile',{method:'PATCH',body:values});
        state.user.name = state.profile.name;
        $('#account-name').textContent = state.profile.name.split(' ')[0];
        const avatar = $('.profile-avatar');
        if (!state.profile.photo) avatar.textContent = (state.profile.name || 'A').slice(0,1).toUpperCase();
        saveLanguage(state.profile.preferred_language);
        setStatus(form,t('profileSaved'),'success');
      } catch(error) { setStatus(form,errorText(error)); }
      finally { busy(form,false); }
    });
    renderDocument('resume'); renderDocument('photo');
  }
  function renderDocument(kind, message = '') {
    const card = $('#document-' + kind);
    const file = state.profile[kind];
    card.innerHTML = '<div class="document-card-heading"><span class="service-icon">' + icon(kind === 'resume' ? 'document' : 'people') + '</span><h3>' + t(kind) + '</h3></div>' + (file ? '<div class="current-file">' + (kind === 'photo' ? '<img class="document-photo" src="' + fileURL(file) + '" alt="' + esc(state.profile.name) + '">' : '') + '<p>' + esc(file.filename) + '</p><span class="file-size">' + number(Math.max(1,Math.ceil(file.size / 1024))) + ' KB</span><div class="file-actions"><a class="subtle-link" href="' + fileURL(file) + '"' + (kind === 'photo' ? ' target="_blank" rel="noopener"' : '') + '>' + t('download') + '</a><button class="inline-button danger-link" type="button" data-remove-file>' + t('removeFile') + '</button></div></div>' : '<p class="no-file">' + t(kind === 'resume' ? 'noResume' : 'noPhoto') + '</p>') + (message ? '<p class="form-status success" role="status">' + esc(message) + '</p>' : '') + '<div data-document-error class="form-status error" role="alert" hidden></div>' + uploadForm(kind);
    bindUpload($('[data-upload]',card),async () => {
      if (kind === 'photo') $('.profile-avatar').innerHTML = '<img src="' + fileURL(state.profile.photo) + '" alt="' + esc(state.profile.name) + '">';
      renderDocument(kind,t('uploaded'));
    });
    const remove = $('[data-remove-file]',card);
    if (remove) remove.addEventListener('click',async () => {
      if (!await confirmAction(t('removeFileQuestion'),file.filename,t('removeFile'))) return;
      remove.disabled = true;
      try { await api('/api/candidate/files/' + encodeURIComponent(file.id),{method:'DELETE'}); state.profile[kind] = null; if(kind === 'photo') $('.profile-avatar').textContent = (state.profile.name || 'A').slice(0,1).toUpperCase(); renderDocument(kind,t('fileRemoved')); }
      catch(error) { const box = $('[data-document-error]',card); box.hidden = false; box.textContent = errorText(error); remove.disabled = false; }
    });
  }
  async function applicationsPanel(page = 1, message = '') {
    const content = $('#account-content');
    content.innerHTML = loading();
    try {
      const data = await api('/api/candidate/applications?page_size=10&page=' + page);
      content.innerHTML = '<div class="account-section-heading"><p class="eyebrow">' + t('applicationsTab') + '</p><h2>' + t('applicationsTitle') + '</h2><p>' + t('applicationsIntro') + '</p></div>' + (message ? '<div class="form-status success" role="status">' + esc(message) + '</div>' : '') + (data.items.length ? '<div class="application-list">' + data.items.map(application => '<article class="application-card"><div class="application-card-top"><div><p class="application-date">' + t('submittedOn') + ' ' + date(application.created_at) + '</p><h3>' + esc(title(application,'job_title')) + '</h3><p class="application-city">' + icon('pin') + esc(application.job_city) + '</p></div><span class="status-badge status-' + esc(application.status) + '">' + esc(enumText('status',application.status)) + '</span></div>' + (application.message ? '<details class="application-message"><summary>' + t('coverMessage') + '</summary><p class="plain-text">' + esc(application.message) + '</p></details>' : '') + '<div class="application-actions">' + (application.resume ? '<a class="subtle-link" href="' + fileURL(application.resume) + '">' + icon('document') + t('resume') + '</a>' : '') + (!['withdrawn','hired','rejected'].includes(application.status) ? '<button class="inline-button" type="button" data-withdraw="' + esc(application.id) + '" data-job-name="' + esc(title(application,'job_title')) + '">' + t('withdraw') + '</button>' : '') + '</div><div class="form-status error" data-application-error role="alert" hidden></div></article>').join('') + '</div>' + pagination(data,'data-app-page') : '<div class="empty-state"><span class="empty-icon">' + icon('briefcase') + '</span><h3>' + t('noApplications') + '</h3><p>' + t('noApplicationsText') + '</p><a class="button" href="' + url('/jobs') + '">' + t('findJob') + '</a></div>');
      $$('[data-app-page]',content).forEach(button => button.addEventListener('click',() => applicationsPanel(Number(button.dataset.appPage))));
      $$('[data-withdraw]',content).forEach(button => button.addEventListener('click',async () => {
        if (!await confirmAction(t('withdrawTitle'),button.dataset.jobName + '. ' + t('withdrawText'),t('withdraw'))) return;
        button.disabled = true;
        try { await api('/api/candidate/applications/' + encodeURIComponent(button.dataset.withdraw) + '/withdraw',{method:'PATCH'}); await applicationsPanel(page,t('withdrawnSuccess')); }
        catch(error) { const box = $('[data-application-error]',button.closest('.application-card')); box.hidden = false; box.textContent = errorText(error); button.disabled = false; }
      }));
    } catch(error) { content.innerHTML = errorBlock(error); $('[data-retry]',content).addEventListener('click',() => applicationsPanel(page)); }
  }
  function securityPanel() {
    $('#account-content').innerHTML = '<div class="content-card security-card"><p class="eyebrow">' + t('securityTab') + '</p><h2>' + t('securityTitle') + '</h2><p class="card-intro">' + t('securityIntro') + '</p><form id="password-form">' + inputField('current_password',t('currentPassword'),'',{required:true,type:'password',max:128,autocomplete:'current-password'}) + inputField('new_password',t('newPassword'),'',{required:true,type:'password',min:12,max:128,autocomplete:'new-password',hint:t('passwordHelp')}) + inputField('confirm_password',t('confirmPassword'),'',{required:true,type:'password',min:12,max:128,autocomplete:'new-password'}) + statusBox() + '<button class="button" type="submit">' + t('changePassword') + '</button></form></div>';
    const form = $('#password-form');
    form.addEventListener('submit',async event => {
      event.preventDefault(); if (!form.reportValidity()) return;
      const values = Object.fromEntries(new FormData(form));
      if (values.new_password !== values.confirm_password) { setStatus(form,t('passwordMismatch')); return; }
      busy(form,true); setStatus(form,'');
      try { await api('/api/auth/change-password',{method:'POST',body:{current_password:values.current_password,new_password:values.new_password}}); form.reset(); setStatus(form,t('passwordChanged'),'success'); }
      catch(error) { setStatus(form,error.code === 'invalid_credentials' ? t('currentPasswordWrong') : errorText(error)); }
      finally { busy(form,false); }
    });
  }
  function employerPage() {
    pageTitle(t('navEmployers'));
    mount('<section class="container page-intro">' + breadcrumbs([{label:t('navEmployers')}]) + '</section><section class="employers employer-page-hero"><div class="container employer-grid"><div class="employer-copy"><p class="eyebrow">' + t('employerEyebrow') + '</p><h1>' + t('employerTitle1') + '<br><span>' + t('employerTitle2') + '</span></h1><p>' + t('employerPageIntro') + '</p><a class="button button-lime" href="#employer-enquiry">' + t('employerCTA') + '</a></div>' + recruitmentCard() + '</div></section><section class="container section-pad employer-enquiry" id="employer-enquiry"><div class="employer-form-copy"><p class="eyebrow">' + t('contactEyebrow') + '</p><h2>' + t('employerFormTitle') + '</h2><p>' + t('employerFormIntro') + '</p>' + contactLinks() + '<div class="employer-note"><span class="service-icon">' + icon('people') + '</span><h3>' + t('recruitment1Title') + '</h3><p>' + t('recruitment1Text') + '</p></div></div><div class="content-card">' + enquiryForm('employer') + '</div></section>');
    bindEnquiries();
  }
  function privacyPage() {
    pageTitle(t('privacy'));
    const email = state.config?.company?.privacy_email || state.config?.company?.contact_email;
    mount('<section class="container page-intro">' + breadcrumbs([{label:t('privacy')}]) + '<p class="eyebrow">' + t('privacyEyebrow') + '</p><h1>' + t('privacyTitle') + '</h1><p class="page-description">' + t('privacyIntro') + '</p></section><section class="container privacy-layout"><nav class="privacy-nav" aria-label="' + t('privacy') + '">' + [1,2,3,4,5,6].map(item => '<a href="#privacy-' + item + '"><span>0' + item + '</span>' + t('privacy' + item + 'Title') + '</a>').join('') + '</nav><div class="privacy-content">' + [1,2,3,4,5,6].map(item => '<section id="privacy-' + item + '"><h2>' + t('privacy' + item + 'Title') + '</h2><p>' + t('privacy' + item + 'Text') + '</p>' + (item === 6 ? '<div class="privacy-contact">' + (email ? '<a class="text-link" href="mailto:' + esc(email) + '">' + esc(email) + '</a>' : '') + '<a class="button button-outline" href="' + url() + '#contact">' + t('contactUs') + '</a></div>' : '') + '</section>').join('') + '</div></section>');
  }
  function notFound() { pageTitle(t('notFoundTitle')); mount('<section class="container section-pad"><div class="empty-state"><span class="empty-icon">' + icon('compass') + '</span><p class="eyebrow centered">404</p><h1>' + t('notFoundTitle') + '</h1><p>' + t('notFoundText') + '</p><a class="button" href="' + url() + '">' + t('returnHome') + '</a></div></section>'); }
  async function boot() {
    renderChrome();
    const results = await Promise.allSettled([api('/api/config'),api('/api/auth/session'),api('/api/meta')]);
    if(results[0].status === 'fulfilled') state.config = results[0].value;
    else state.configFailed = true;
    if(results[1].status === 'fulfilled') { state.user = results[1].value.user; state.csrf = results[1].value.csrf_token; }
    else state.sessionFailed = true;
    if(results[2].status === 'fulfilled') state.meta = results[2].value;
    else state.metaFailed = true;
    renderChrome();
    try {
      if(path === '/') await homePage();
      else if(path === '/jobs') await jobsPage();
      else if(/^\/jobs\/[^/]+$/.test(path)) await jobPage(decodeURIComponent(path.slice(6)));
      else if(/^\/locations\/[^/]+$/.test(path)) await jobsPage(decodeURIComponent(path.slice(11)));
      else if(path === '/account') await accountPage();
      else if(path === '/login') authPage();
      else if(path === '/register') authPage(true);
      else if(path === '/employers') employerPage();
      else if(path === '/privacy') privacyPage();
      else notFound();
      if (location.hash) {
        let target;
        try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (_) { /* Ignore malformed fragment. */ }
        if (target) target.scrollIntoView();
      }
    } catch(error) { mount('<section class="container section-pad">' + errorBlock(error) + '</section>'); $('[data-retry]').addEventListener('click',() => location.reload()); }
  }
  boot();
})();
