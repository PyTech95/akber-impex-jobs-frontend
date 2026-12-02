'use strict';

const jobs = [
  { id: 'sales', title: 'Менеджер по продажам', category: 'Продажи', city: 'Москва', format: 'В офисе', icon: 'briefcase', description: 'Общение с клиентами, подготовка предложений и сопровождение заказов.', duties: ['Знакомство с задачами клиентов и подготовка предложений.', 'Поддержание деловой коммуникации и сопровождение заказов.'] },
  { id: 'support', title: 'Специалист клиентской поддержки', category: 'Клиентский сервис', city: 'Санкт-Петербург', format: 'Удалённо', icon: 'chat', description: 'Обработка обращений, помощь клиентам и взаимодействие с командой.', duties: ['Обработка входящих обращений и уточнение вопросов клиентов.', 'Передача сложных задач профильным специалистам и обратная связь.'] },
  { id: 'warehouse', title: 'Кладовщик', category: 'Логистика', city: 'Казань', format: 'На месте', icon: 'box', description: 'Приём и размещение товаров, комплектация заказов и инвентаризация.', duties: ['Приём, размещение и учёт товаров на складе.', 'Комплектация заказов и участие в инвентаризации.'] },
  { id: 'office', title: 'Офис-менеджер', category: 'Административная работа', city: 'Москва', format: 'В офисе', icon: 'building', description: 'Координация офисных задач, работа с документами и поддержка команды.', duties: ['Координация организационных вопросов и офисных задач.', 'Работа с документами и информационная поддержка сотрудников.'] },
  { id: 'accountant', title: 'Бухгалтер', category: 'Финансы', city: 'Екатеринбург', format: 'Гибридный формат', icon: 'document', description: 'Первичные документы, сверка данных и подготовка учётной информации.', duties: ['Обработка первичных документов и сверка учётных данных.', 'Подготовка информации для внутренних рабочих процессов.'] },
  { id: 'technician', title: 'Техник по обслуживанию оборудования', category: 'Производство', city: 'Нижний Новгород', format: 'На месте', icon: 'compass', description: 'Осмотры, диагностика неисправностей и обслуживание оборудования.', duties: ['Плановые осмотры оборудования и выявление неисправностей.', 'Участие в техническом обслуживании по согласованным задачам.'] }
];

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function reducedMotion() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
function revealContact() {
  document.querySelector('#contact').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
  document.querySelector('#contact-name').focus({ preventScroll: true });
}

const menuButton = document.querySelector('.menu-toggle');
const mobileNav = document.querySelector('#mobile-nav');
function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Открыть меню');
  menuButton.querySelector('use').setAttribute('href', '#i-menu');
  mobileNav.hidden = true;
}
menuButton.addEventListener('click', function () {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!isOpen));
  menuButton.setAttribute('aria-label', isOpen ? 'Открыть меню' : 'Закрыть меню');
  menuButton.querySelector('use').setAttribute('href', isOpen ? '#i-menu' : '#i-close');
  mobileNav.hidden = isOpen;
});
mobileNav.querySelectorAll('a').forEach(function (link) { link.addEventListener('click', closeMenu); });
document.addEventListener('keydown', function (event) {
  if (event.key !== 'Escape' || mobileNav.hidden) return;
  const restoreFocus = mobileNav.contains(document.activeElement);
  closeMenu();
  if (restoreFocus) menuButton.focus();
});
window.matchMedia('(min-width: 1031px)').addEventListener('change', function (event) { if (event.matches) closeMenu(); });

const jobGrid = document.querySelector('#job-grid');
const jobSearch = document.querySelector('#job-search');
const queryInput = document.querySelector('#job-query');
const citySelect = document.querySelector('#job-city');
const categorySelect = document.querySelector('#job-category');
const resetSearch = document.querySelector('#reset-search');
const resultsCount = document.querySelector('#results-count');
const emptyState = document.querySelector('#empty-state');
function normalize(text) { return text.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim(); }
function makeJobCard(job) {
  const card = element('article', 'job-card');
  card.dataset.jobId = job.id;
  const top = element('div', 'job-card-top');
  const category = element('span', 'job-category');
  category.append(icon(job.icon), document.createTextNode(job.category));
  top.append(category, element('span', 'job-demo', 'Демо'));
  const title = element('h3', '', job.title);
  const meta = element('div', 'job-meta');
  const city = element('span');
  city.append(icon('pin'), document.createTextNode(job.city));
  const format = element('span');
  format.append(icon('clock'), document.createTextNode(job.format));
  meta.append(city, format);
  const description = element('p', 'job-card-description', job.description);
  const button = element('button', 'button button-outline', 'Подробнее');
  button.type = 'button';
  button.setAttribute('aria-label', 'Подробнее: ' + job.title);
  button.addEventListener('click', function () { openJob(job); });
  card.append(top, title, meta, description, button);
  return card;
}
function filterJobs() {
  const words = normalize(queryInput.value).split(/\s+/).filter(Boolean);
  const city = citySelect.value;
  const category = categorySelect.value;
  const filtered = jobs.filter(function (job) {
    const searchable = normalize(job.title + ' ' + job.category + ' ' + job.description);
    return words.every(function (word) { return searchable.includes(word); }) && (!city || job.city === city) && (!category || job.category === category);
  });
  jobGrid.replaceChildren(...filtered.map(makeJobCard));
  emptyState.hidden = filtered.length !== 0;
  jobGrid.hidden = filtered.length === 0;
  resultsCount.textContent = 'Найдено примеров: ' + filtered.length;
  resetSearch.hidden = !queryInput.value.trim() && !city && !category;
}
function resetFilters() {
  jobSearch.reset();
  filterJobs();
}
jobSearch.addEventListener('submit', function (event) { event.preventDefault(); filterJobs(); });
queryInput.addEventListener('input', filterJobs);
citySelect.addEventListener('change', filterJobs);
categorySelect.addEventListener('change', filterJobs);
resetSearch.addEventListener('click', resetFilters);
document.querySelector('#reset-empty').addEventListener('click', resetFilters);

const enquiryForm = document.querySelector('#enquiry-form');
const formStatus = document.querySelector('#form-status');
const companyField = document.querySelector('#company-field');
const companyInput = enquiryForm.elements.namedItem('company');
const roleInput = document.querySelector('#contact-role');
const selectedJobBanner = document.querySelector('#selected-job');
let selectedJob = null;
let audience = 'candidate';
function setAudience(value) {
  audience = value === 'employer' ? 'employer' : 'candidate';
  const employer = audience === 'employer';
  document.querySelector('#audience-value').value = audience;
  document.querySelectorAll('[data-switch]').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.switch === audience)); });
  companyField.hidden = !employer;
  companyInput.disabled = !employer;
  companyInput.required = employer;
  document.querySelector('#name-label').textContent = employer ? 'Контактное лицо' : 'Ваше имя';
  document.querySelector('#role-label').textContent = employer ? 'Кого вы ищете?' : 'Желаемая должность';
  roleInput.placeholder = employer ? 'Название должности' : 'Какую работу вы ищете?';
  document.querySelector('#message-label').textContent = employer ? 'Основные задачи и требования' : 'Расскажите о своём опыте';
  enquiryForm.elements.namedItem('message').placeholder = employer ? 'Задачи, требования и условия работы' : 'Опыт, навыки и пожелания к работе';
  document.querySelector('#enquiry-submit').textContent = employer ? 'Проверить заявку на подбор' : 'Проверить форму отклика';
  document.querySelector('#contact-description').textContent = employer ? 'Расскажите о вашей компании и специалисте, которого вы хотели бы найти.' : 'Расскажите о себе, своём опыте и работе, которую хотели бы найти.';
  if (employer) { selectedJob = null; selectedJobBanner.hidden = true; }
  formStatus.hidden = true;
  Array.from(enquiryForm.elements).forEach(function (field) { if (typeof field.setCustomValidity === 'function') field.setCustomValidity(''); });
}
document.querySelectorAll('[data-switch]').forEach(function (button) { button.addEventListener('click', function () { setAudience(button.dataset.switch); }); });
document.querySelectorAll('[data-audience-link]').forEach(function (link) {
  link.addEventListener('click', function (event) {
    event.preventDefault();
    setAudience(link.dataset.audienceLink);
    closeMenu();
    revealContact();
  });
});

const dialog = document.querySelector('#detail-dialog');
const dialogTitle = document.querySelector('#dialog-title');
const dialogEyebrow = document.querySelector('#dialog-eyebrow');
const dialogContent = document.querySelector('#dialog-content');
const dialogCTA = document.querySelector('#dialog-cta');
let activeJob = null;
function openDialog() {
  closeMenu();
  document.body.classList.add('dialog-open');
  dialog.showModal();
}
function openJob(job) {
  activeJob = job;
  dialogEyebrow.textContent = 'ДЕМОНСТРАЦИОННАЯ ВАКАНСИЯ';
  dialogTitle.textContent = job.title;
  dialogContent.replaceChildren();
  const meta = element('div', 'dialog-meta');
  [job.category, job.city, job.format].forEach(function (text) { meta.append(element('span', '', text)); });
  const heading = element('h3', '', 'Что может входить в задачи');
  const list = element('ul');
  job.duties.forEach(function (duty) { list.append(element('li', '', duty)); });
  const note = element('p', 'dialog-demo-note', 'Эта карточка показывает, как будет выглядеть описание вакансии. Это пример, а не действующее предложение. Приём откликов в демоверсии отключён.');
  dialogContent.append(meta, element('p', '', job.description), heading, list, note);
  dialogCTA.hidden = false;
  openDialog();
}
dialog.querySelector('.dialog-close').addEventListener('click', function () { dialog.close(); });
dialog.addEventListener('close', function () { document.body.classList.remove('dialog-open'); });
dialog.addEventListener('click', function (event) {
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  }
});
dialogCTA.addEventListener('click', function () {
  if (!activeJob) return;
  const job = activeJob;
  setAudience('candidate');
  selectedJob = job;
  roleInput.value = job.title;
  document.querySelector('#contact-city').value = job.city;
  selectedJobBanner.textContent = 'Пример вакансии: ' + job.title + ' · ' + job.city;
  selectedJobBanner.hidden = false;
  dialog.close();
  revealContact();
});
document.querySelectorAll('[data-info]').forEach(function (button) {
  button.addEventListener('click', function () {
    activeJob = null;
    dialogCTA.hidden = true;
    dialogContent.replaceChildren();
    if (button.dataset.info === 'company') {
      dialogEyebrow.textContent = 'ИНФОРМАЦИЯ О КОМПАНИИ';
      dialogTitle.textContent = 'AKBER IMPEX';
      dialogContent.append(element('p', '', 'AKBER IMPEX · Москва, Россия'), element('p', '', 'Демонстрационный сайт услуг по подбору персонала и карьерному консультированию. Содержание подготовлено для обсуждения и согласования.'));
    } else {
      dialogEyebrow.textContent = 'ДЕМОНСТРАЦИОННАЯ ВЕРСИЯ';
      dialogTitle.textContent = 'Знакомство с будущим сайтом';
      ['Это демонстрация сайта кадрового агентства AKBER IMPEX. Содержание услуг подготовлено для обсуждения и согласования.', 'Все вакансии — иллюстративные примеры. Они не являются действующими предложениями о работе, а указанные города не обозначают наличие офисов компании.', 'Формы проверяют заполнение полей только в открытой странице. Данные не отправляются, не сохраняются в браузере и не передаются третьим лицам.', 'Фотография используется как иллюстрация собеседования и не представляет сотрудников компании.'].forEach(function (text) { dialogContent.append(element('p', '', text)); });
    }
    openDialog();
  });
});

document.querySelectorAll('.faq details').forEach(function (detail) {
  detail.addEventListener('toggle', function () {
    if (detail.open) document.querySelectorAll('.faq details').forEach(function (other) { if (other !== detail) other.open = false; });
  });
});
enquiryForm.addEventListener('submit', function (event) {
  event.preventDefault();
  const name = enquiryForm.elements.namedItem('name');
  const message = enquiryForm.elements.namedItem('message');
  name.setCustomValidity(name.value.trim().length < 2 ? 'Укажите, пожалуйста, ваше имя.' : '');
  roleInput.setCustomValidity(roleInput.value.trim().length < 2 ? 'Укажите название должности.' : '');
  message.setCustomValidity(message.value.trim().length < 10 ? 'Добавьте краткое описание: не менее 10 символов.' : '');
  if (audience === 'employer') companyInput.setCustomValidity(companyInput.value.trim().length < 2 ? 'Укажите название компании.' : '');
  if (!enquiryForm.reportValidity()) return;
  formStatus.hidden = false;
  formStatus.textContent = 'Спасибо, ' + name.value.trim() + '! Форма заполнена корректно. Это демонстрация: ' + (audience === 'employer' ? 'заявка на подбор' : 'отклик') + ' не отправлен' + (audience === 'employer' ? 'а' : '') + ', данные не сохранены.';
  formStatus.focus({ preventScroll: true });
  formStatus.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
});
enquiryForm.addEventListener('input', function (event) {
  if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
  formStatus.hidden = true;
  if (event.target === roleInput && selectedJob && roleInput.value !== selectedJob.title) { selectedJob = null; selectedJobBanner.hidden = true; }
});

// Enable the form only after its local-only submit handler is installed.
document.querySelector('#enquiry-submit').disabled = false;
filterJobs();
