/* AKBER IMPEX administration. All records are read from and saved to the API. */
'use strict';

(() => {
  const COPY = {
    admin: ['Панель управления', 'Administration'], recruitment: ['ПОДБОР ПЕРСОНАЛА', 'RECRUITMENT SERVICES'],
    workspace: ['Рабочее пространство', 'Workspace'], overview: ['Обзор', 'Overview'], jobs: ['Вакансии', 'Jobs'],
    candidates: ['Кандидаты', 'Candidates'], applications: ['Отклики', 'Applications'], enquiries: ['Обращения', 'Enquiries'],
    settings: ['Настройки', 'Settings'], audit: ['Журнал действий', 'Activity log'], public_site: ['Открыть сайт', 'View website'],
    language: ['Язык', 'Language'], administrator: ['Администратор', 'Administrator'], logout: ['Выйти', 'Sign out'],
    open_menu: ['Открыть меню', 'Open navigation'], close_menu: ['Закрыть меню', 'Close navigation'],
    loading: ['Загрузка…', 'Loading…'], saving: ['Сохранение…', 'Saving…'], working: ['Пожалуйста, подождите…', 'Please wait…'],
    retry: ['Повторить', 'Try again'], refresh: ['Обновить', 'Refresh'], close: ['Закрыть', 'Close'], cancel: ['Отмена', 'Cancel'],
    save: ['Сохранить изменения', 'Save changes'], create: ['Создать', 'Create'], edit: ['Редактировать', 'Edit'],
    delete: ['Удалить', 'Delete'], delete_permanent: ['Удалить навсегда', 'Delete permanently'], view: ['Открыть', 'View'],
    search: ['Поиск', 'Search'], filter: ['Найти', 'Search'], clear: ['Сбросить', 'Clear'], status: ['Статус', 'Status'],
    all_statuses: ['Все статусы', 'All statuses'], all_types: ['Все типы', 'All types'], all_jobs: ['Все вакансии', 'All jobs'],
    previous: ['Назад', 'Previous'], next: ['Далее', 'Next'], records: ['Записей: {count}', '{count} records'],
    page_of: ['Страница {page} из {pages}', 'Page {page} of {pages}'], range: ['{from}–{to} из {total}', '{from}–{to} of {total}'],
    no_results: ['Ничего не найдено', 'No matching results'], no_results_desc: ['Измените запрос или сбросьте фильтры.', 'Try another search or clear the filters.'],
    saved: ['Изменения сохранены.', 'Changes saved.'], deleted: ['Запись удалена.', 'Record deleted.'], created: ['Запись создана.', 'Record created.'],
    name: ['Имя и фамилия', 'Full name'], email: ['Электронная почта', 'Email address'], phone: ['Телефон', 'Phone'],
    city: ['Город', 'City'], country_code: ['Код страны (ISO)', 'Country code (ISO)'], country_help: ['Две буквы: RU, IN, AE, GB и др. Для удалённой работы — страна проживания кандидата.', 'Two letters: RU, IN, AE, GB, etc. For remote roles, use the candidate’s eligible country.'], password: ['Пароль', 'Password'], confirm_password: ['Повторите пароль', 'Confirm password'],
    show: ['Показать', 'Show'], hide: ['Скрыть', 'Hide'], password_help: ['От 12 до 128 символов. Используйте уникальный пароль.', 'Use a unique password of 12–128 characters.'],
    password_mismatch: ['Пароли не совпадают.', 'The passwords do not match.'], required_note: ['Поля со звёздочкой обязательны.', 'Fields marked with an asterisk are required.'],
    login_title: ['С возвращением', 'Welcome back'], login_desc: ['Войдите, чтобы управлять вакансиями, кандидатами и откликами.', 'Sign in to manage your jobs, candidates and applications.'],
    login: ['Войти в панель', 'Sign in'], auth_pitch: ['Люди. Возможности. Результат.', 'People. Opportunity. Progress.'],
    auth_pitch_desc: ['Всё для внимательной работы с кандидатами — в одном рабочем пространстве.', 'One considered workspace for every stage of your recruitment process.'],
    auth_benefit_1: ['Вакансии на русском и английском', 'Jobs in Russian and English'],
    auth_benefit_2: ['Кандидаты, резюме и история откликов', 'Candidates, résumés and application history'],
    auth_benefit_3: ['Статусы подбора и заметки команды', 'Recruitment stages and team notes'],
    auth_private: ['Доступ только для уполномоченных сотрудников.', 'Access is restricted to authorised team members.'],
    auth_footer: ['AKBER IMPEX · Управление подбором персонала', 'AKBER IMPEX · Recruitment management'],
    setup_title: ['Создайте администратора', 'Create your administrator'],
    setup_desc: ['Первичная настройка. Используйте секретный код настройки, полученный у владельца проекта.', 'First-time setup. Enter the private setup token supplied by the project owner.'],
    setup_token: ['Код первоначальной настройки', 'Initial setup token'], setup: ['Создать администратора', 'Create administrator'],
    setup_help: ['Код действует только до создания первого администратора.', 'This token works only until the first administrator is created.'],
    blocked_title: ['Нужен доступ администратора', 'Administrator access required'],
    blocked_desc: ['Вы вошли как кандидат. Для этой панели нужна учётная запись администратора.', 'You are signed in as a candidate. This workspace requires an administrator account.'],
    candidate_portal: ['Личный кабинет кандидата', 'Candidate account'], session_expired: ['Сессия завершена. Войдите снова.', 'Your session has expired. Please sign in again.'],
    overview_desc: ['Все этапы подбора — от первой вакансии до нового сотрудника.', 'A clear view of your recruitment, from the first job post to the next hire.'],
    total_jobs: ['Всего вакансий', 'Total jobs'], published_jobs: ['Опубликовано', 'Published jobs'], total_candidates: ['Кандидаты в базе', 'Candidates'],
    total_applications: ['Всего откликов', 'Total applications'], new_enquiries: ['Новые обращения', 'New enquiries'],
    pipeline: ['Этапы подбора', 'Recruitment pipeline'], quick_actions: ['Быстрые действия', 'Quick actions'],
    new_job: ['Добавить вакансию', 'Create a job'], new_job_desc: ['Подготовьте вакансию на двух языках.', 'Prepare a job in both languages.'],
    new_candidate: ['Добавить кандидата', 'Add a candidate'], new_candidate_desc: ['Создайте профиль нового кандидата.', 'Create a profile for a new candidate.'],
    review_enquiries: ['Проверить обращения', 'Review enquiries'], review_enquiries_desc: ['Запросы работодателей и посетителей сайта.', 'Requests from employers and website visitors.'],
    recent_applications: ['Последние отклики', 'Recent applications'], view_all: ['Посмотреть все', 'View all'],
    overview_empty: ['Пока нет откликов', 'No applications yet'], overview_empty_desc: ['Опубликуйте первую вакансию. Новые отклики появятся здесь.', 'Publish your first job. New applications will appear here.'],
    jobs_desc: ['Создавайте, публикуйте и обновляйте вакансии на двух языках.', 'Create, publish and update opportunities in both languages.'],
    jobs_search: ['Должность или город', 'Job title or city'], jobs_empty: ['Первая вакансия начинается здесь', 'Your first job starts here'],
    jobs_empty_desc: ['Создайте вакансию, добавьте описание на двух языках и опубликуйте её на сайте.', 'Create a job, add its description in both languages and publish it on the website.'],
    job: ['Вакансия', 'Job'], category: ['Направление', 'Category'], employment_type: ['Занятость', 'Employment type'], remote_mode: ['Формат работы', 'Work arrangement'],
    salary: ['Зарплата', 'Salary'], salary_min: ['Зарплата от', 'Minimum salary'], salary_max: ['Зарплата до', 'Maximum salary'], currency: ['Валюта', 'Currency'],
    negotiable: ['Не указана', 'Not specified'], from_amount: ['От {amount}', 'From {amount}'], to_amount: ['До {amount}', 'Up to {amount}'],
    job_title: ['Название должности', 'Job title'], description: ['Описание вакансии', 'Job description'], requirements: ['Требования', 'Requirements'],
    russian_content: ['Русская версия', 'Russian version'], english_content: ['Английская версия', 'English version'],
    job_editor_desc: ['Вакансия будет отображаться на выбранном посетителем языке.', 'Visitors will see the job in their chosen language.'],
    job_edit: ['Редактирование вакансии', 'Edit job'], job_create: ['Новая вакансия', 'New job'],
    job_publish_help: ['Для публикации заполните названия и описания на обоих языках. Черновик скрыт от посетителей.', 'Publishing requires titles and descriptions in both languages. Drafts are hidden from visitors.'],
    valid_until: ['Дата окончания публикации', 'Publication end date'], valid_help: ['Необязательно. Вакансия будет скрыта по окончании указанного дня (UTC).', 'Optional. The job is hidden after this date ends (UTC).'],
    salary_help: ['Укажите сумму за месяц. Оставьте пустым, если зарплата не публикуется.', 'Enter the monthly amount. Leave blank if salary is not published.'],
    salary_invalid: ['Минимальная зарплата не может быть выше максимальной.', 'Minimum salary cannot exceed maximum salary.'],
    publication_required: ['Для публикации нужны названия и описания на русском и английском.', 'Add titles and descriptions in Russian and English before publishing.'],
    preview: ['Посмотреть на сайте', 'View on website'], details: ['Основные сведения', 'Details'], updated: ['Обновлено', 'Updated'], created_at: ['Создано', 'Created'],
    expires: ['До', 'Closes'], no_deadline: ['Без срока', 'No deadline'], expired: ['Срок истёк', 'Expired'],
    delete_job_title: ['Удалить вакансию?', 'Delete this job?'], delete_job_desc: ['Вакансия исчезнет с сайта. Уже полученные отклики и сведения о вакансии в них сохранятся.', 'This job will be removed from the website. Existing applications and their job snapshots will be retained.'],
    confirm_delete: ['Подтверждаю удаление этой записи.', 'I confirm that I want to delete this record.'],
    candidates_desc: ['Контакты, опыт, документы и история каждого кандидата.', 'Contact information, experience, documents and each candidate’s history.'],
    candidates_search: ['Имя, email или город', 'Name, email or city'], candidates_empty: ['Кандидатов пока нет', 'No candidates yet'],
    candidates_empty_desc: ['Кандидаты появятся после регистрации на сайте. Вы также можете добавить профиль вручную.', 'Candidates appear after registering on the website. You can also create a profile manually.'],
    candidate: ['Кандидат', 'Candidate'], headline: ['Профессиональный заголовок', 'Professional headline'], experience: ['Опыт работы', 'Work experience'],
    skills: ['Навыки', 'Skills'], preferred_language: ['Предпочитаемый язык', 'Preferred language'], account: ['Учётная запись', 'Account'],
    candidate_edit: ['Редактирование кандидата', 'Edit candidate'], candidate_create: ['Новый кандидат', 'New candidate'], candidate_details: ['Карточка кандидата', 'Candidate profile'],
    initial_password: ['Первоначальный пароль', 'Initial password'], initial_password_help: ['Передайте пароль кандидату безопасным способом. После входа он сможет изменить его.', 'Share this password securely with the candidate. They can change it after signing in.'],
    email_fixed: ['Email используется для входа и не изменяется в этой форме.', 'This email is used to sign in and cannot be changed here.'],
    account_active: ['Разрешить кандидату вход в аккаунт', 'Allow the candidate to sign in'],
    inactive_help: ['При отключении вход и активные сессии кандидата будут заблокированы.', 'Disabling this prevents sign-in and blocks the candidate’s active sessions.'],
    admin_notes: ['Внутренние заметки', 'Internal notes'], notes_help: ['Видны только администраторам.', 'Visible only to administrators.'],
    candidate_history: ['История откликов', 'Application history'], candidate_no_apps: ['Кандидат ещё не отправлял отклики.', 'This candidate has not submitted any applications yet.'],
    resume: ['Резюме', 'Résumé'], photo: ['Фото', 'Photo'], attachments: ['Документы кандидата', 'Candidate documents'],
    no_attachments: ['Кандидат ещё не загрузил документы.', 'The candidate has not uploaded any documents yet.'], download: ['Скачать', 'Download'],
    view_photo: ['Открыть фото', 'View photo'], private_files: ['Документы доступны только кандидату и администраторам.', 'Documents are available only to the candidate and administrators.'],
    no_information: ['Не указано', 'Not provided'], delete_candidate_title: ['Удалить кандидата навсегда?', 'Permanently delete this candidate?'],
    delete_candidate_desc: ['Будут удалены профиль, резюме, фото, все отклики и активные сессии этого кандидата. Это действие нельзя отменить.', 'The candidate’s profile, résumé, photo, all applications and active sessions will be deleted. This cannot be undone.'],
    applications_desc: ['Просматривайте резюме и ведите кандидатов по этапам подбора.', 'Review résumés and move candidates through your recruitment process.'],
    applications_search: ['Кандидат или вакансия', 'Candidate or job title'], applications_empty: ['Новые возможности — впереди', 'Ready for your next application'],
    applications_empty_desc: ['Когда кандидат откликнется на вакансию, его документы и сообщение появятся здесь.', 'When a candidate applies, their documents and message will appear here.'],
    application_details: ['Просмотр отклика', 'Application details'], applied_at: ['Дата отклика', 'Applied'], message: ['Сообщение', 'Message'],
    no_message: ['Кандидат не добавил сообщение.', 'The candidate did not add a message.'], application_files: ['Документы в этом отклике', 'Documents submitted with this application'],
    snapshot_note: ['Это документы, приложенные при отклике. Текущий профиль кандидата может содержать более новые версии.', 'These files were attached when the candidate applied. Their current profile may contain newer versions.'],
    review: ['Результат рассмотрения', 'Application review'], review_help: ['Обновлённый статус будет виден кандидату в личном кабинете.', 'The candidate will see the updated status in their account.'],
    view_candidate: ['Открыть кандидата', 'Open candidate'], withdrawn_note: ['Кандидат отозвал этот отклик.', 'The candidate has withdrawn this application.'],
    enquiries_desc: ['Запросы на подбор персонала и сообщения с сайта.', 'Recruitment requests and messages from your website.'],
    enquiries_search: ['Имя, компания или email', 'Name, company or email'], enquiries_empty: ['Входящих обращений пока нет', 'Your inbox is clear'],
    enquiries_empty_desc: ['Отправленные через сайт запросы работодателей и другие обращения появятся здесь.', 'Employer requests and other messages submitted on your website will appear here.'],
    enquiry_details: ['Просмотр обращения', 'Enquiry details'], type: ['Тип', 'Type'], company: ['Компания', 'Company'], role: ['Кого нужно найти', 'Role to fill'],
    employer: ['Работодатель', 'Employer'], general: ['Общий вопрос', 'General enquiry'], received_at: ['Получено', 'Received'],
    delete_enquiry_title: ['Удалить обращение?', 'Delete this enquiry?'], delete_enquiry_desc: ['Сообщение и внутренние заметки будут удалены навсегда.', 'The message and internal notes will be permanently deleted.'],
    settings_desc: ['Контактные данные сайта и безопасность вашей учётной записи.', 'Your public contact information and account security.'],
    company_settings: ['Контакты компании', 'Company contact details'], company_settings_desc: ['Эти данные используются на публичном сайте. Заполняйте только подтверждённые контакты.', 'These details appear on the public website. Use only verified company contact information.'],
    company_name: ['Название компании', 'Company name'], contact_email: ['Email для обращений', 'Contact email'], contact_phone: ['Контактный телефон', 'Contact phone'],
    website_url: ['Адрес сайта', 'Website URL'], website_help: ['Полный адрес, начинающийся с https://', 'Full address beginning with https://'],
    privacy_email: ['Email по вопросам персональных данных', 'Privacy contact email'], optional_contacts: ['Необязательные поля можно оставить пустыми.', 'Optional contact fields may be left blank.'],
    security: ['Безопасность аккаунта', 'Account security'], security_desc: ['Регулярно обновляйте пароль и храните его в безопасном месте.', 'Keep your password unique and store it securely.'],
    current_password: ['Текущий пароль', 'Current password'], new_password: ['Новый пароль', 'New password'], change_password: ['Изменить пароль', 'Change password'],
    password_changed: ['Пароль изменён. Остальные сессии завершены.', 'Password changed. Other sessions have been signed out.'],
    audit_desc: ['История административных изменений для прозрачной работы команды.', 'A history of administrative changes for clear team accountability.'],
    audit_empty: ['Журнал пока пуст', 'No activity recorded yet'], audit_empty_desc: ['Административные действия будут появляться здесь по мере работы.', 'Administrative actions will appear here as you work.'],
    action: ['Действие', 'Action'], entity: ['Объект', 'Record'], actor: ['Сотрудник', 'Team member'], date: ['Дата', 'Date'],
    system: ['Система', 'System'], record_id: ['ID записи', 'Record ID'], team_only: ['Только для команды', 'Team access only'],
    error_generic: ['Не удалось выполнить запрос. Попробуйте ещё раз.', 'The request could not be completed. Please try again.'],
    error_connection: ['Не удалось подключиться к серверу. Проверьте соединение и повторите попытку.', 'Unable to reach the server. Check your connection and try again.'],
    error_timeout: ['Сервер отвечает дольше обычного. Проверьте результат перед повторной отправкой.', 'The server is taking longer than expected. Check the result before submitting again.'],
    error_server: ['Сервис временно недоступен. Попробуйте позже.', 'The service is temporarily unavailable. Please try again shortly.'],
    error_busy: ['Сервер временно занят. Подождите несколько секунд и повторите попытку.', 'The server is busy. Please wait a few seconds and try again.'],
    error_auth: ['Неверный email или пароль.', 'The email or password is incorrect.'], error_forbidden: ['У вас нет доступа к этому действию.', 'You do not have permission to perform this action.'],
    error_csrf: ['Сессия требует обновления. Обновите страницу и повторите действие.', 'Refresh this page to renew your session, then try again.'],
    error_validation: ['Проверьте заполненные поля. Некоторые значения недопустимы.', 'Please check the form. Some values are invalid.'],
    error_conflict: ['Запись уже существует или была изменена. Обновите страницу и проверьте данные.', 'This record already exists or has changed. Refresh and check the latest details.'],
    error_email: ['Этот email уже используется.', 'This email address is already in use.'], error_missing: ['Запись не найдена. Возможно, она уже удалена.', 'This record was not found. It may have been deleted.'],
    error_rate: ['Слишком много попыток. Подождите немного и повторите.', 'Too many attempts. Please wait a little and try again.'],
    error_setup: ['Код настройки неверен или настройка уже завершена.', 'The setup token is invalid or initial setup is already complete.'],
    error_inactive: ['Эта учётная запись отключена. Обратитесь к администратору.', 'This account is disabled. Contact your administrator.'],
    error_password: ['Текущий пароль неверен.', 'The current password is incorrect.'],
    error_invalid_url: ['Укажите корректный HTTPS-адрес сайта.', 'Enter a valid HTTPS website address.'],
    unsaved_title: ['Есть несохранённые изменения', 'You have unsaved changes'],
    unsaved_desc: ['Закрыть форму и отменить внесённые изменения?', 'Close this form and discard your changes?'],
    discard: ['Не сохранять', 'Discard changes'], keep_editing: ['Продолжить редактирование', 'Keep editing']
  };
  const STATUS = {
    draft: ['Черновик', 'Draft'], published: ['Опубликована', 'Published'], closed: ['Закрыто', 'Closed'],
    new: ['Новый', 'New'], reviewing: ['На рассмотрении', 'In review'], shortlisted: ['В отборе', 'Shortlisted'],
    interview: ['Собеседование', 'Interview'], offered: ['Предложение', 'Offer made'], hired: ['Принят на работу', 'Hired'],
    rejected: ['Отказ', 'Not selected'], withdrawn: ['Отозван', 'Withdrawn'], contacted: ['Связались', 'Contacted'],
    active: ['Активен', 'Active'], inactive: ['Отключён', 'Disabled'],
    full_time: ['Полная занятость', 'Full time'], part_time: ['Частичная занятость', 'Part time'], contract: ['По договору', 'Contract'],
    temporary: ['Временная работа', 'Temporary'], onsite: ['На месте', 'On site'], hybrid: ['Гибридный', 'Hybrid'], remote: ['Удалённо', 'Remote'],
    sales: ['Продажи', 'Sales'], customer_service: ['Клиентский сервис', 'Customer service'], logistics: ['Логистика', 'Logistics'],
    administration: ['Административная работа', 'Administration'], finance: ['Финансы', 'Finance'], engineering: ['Инженерия', 'Engineering'],
    it: ['Информационные технологии', 'Information technology'], healthcare: ['Здравоохранение', 'Healthcare'],
    hospitality: ['Гостиницы и рестораны', 'Hospitality'], other: ['Другое', 'Other'], ru: ['Русский', 'Russian'], en: ['Английский', 'English']
  };
  const APPLICATION_STATUSES = ['new', 'reviewing', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn'];
  const JOB_STATUSES = ['draft', 'published', 'closed'];
  const ENQUIRY_STATUSES = ['new', 'contacted', 'closed'];
  const CATEGORIES = ['sales', 'customer_service', 'logistics', 'administration', 'finance', 'engineering', 'it', 'healthcare', 'hospitality', 'other'];
  const VIEWS = ['overview', 'jobs', 'candidates', 'applications', 'enquiries', 'settings', 'audit'];
  const ICONS = {
    overview: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h7v7h-7z'],
    jobs: ['M3 7h18v14H3z', 'M8 7V3h8v4', 'M3 12c5 3 13 3 18 0', 'M10 12h4v4h-4z'],
    candidates: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
    applications: ['M9 3H5v18h14V3h-4', 'M9 2h6v4H9z', 'M8 11h8', 'M8 15h6'],
    enquiries: ['M3 4h18v13H8l-5 4z', 'M7 8h10', 'M7 12h7'],
    settings: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'm9 3 1-2h4l1 2 2 1 2-1 2 4-1 2v3l1 2-2 4-2-1-2 1-1 3h-4l-1-3-2-1-2 1-2-4 1-2V9L3 7l2-4 2 1z'],
    audit: ['M12 8v5l3 2', 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9'],
    globe: ['M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9', 'M3 12h18', 'M12 3c5 5 5 13 0 18-5-5-5-13 0-18'],
    plus: ['M12 5v14', 'M5 12h14'], close: ['M6 6l12 12', 'M6 18 18 6'], menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
    shield: ['M12 2 3 6v6c0 6 9 10 9 10s9-4 9-10V6z', 'm8 12 3 3 5-6'], lock: ['M5 10h14v11H5z', 'M8 10V6a4 4 0 0 1 8 0v4', 'M12 14v3'],
    logout: ['M9 3H4v18h5', 'M12 7h8v10h-8z', 'M16 10v4'], edit: ['m15 3 6 6-11 11-7 1 1-7z', 'm12 6 6 6'],
    delete: ['M3 6h18', 'M8 6V3h8v3', 'M5 6l1 15h12l1-15', 'M10 10v7', 'M14 10v7'],
    document: ['M14 2H4v20h16V8z', 'M14 2v6h6', 'M8 12h8', 'M8 16h6'], photo: ['M3 3h18v18H3z', 'm3 17 6-6 5 5 3-3 4 4', 'M16 6h.01'],
    check: ['m4 12 5 5L20 6'], info: ['M12 8h.01', 'M12 11v6', 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9'],
    search: ['M18 10a7 7 0 1 1-7-7 7 7 0 0 1 7 7', 'm16 16 5 5']
  };
  const app = document.getElementById('admin-app');
  const modal = document.getElementById('admin-modal');
  const confirmModal = document.getElementById('admin-confirm');
  const toastElement = document.getElementById('admin-toast');
  let nextFieldId = 0;
  let viewSequence = 0;
  let modalSequence = 0;
  let toastTimer;
  let modalCloseHandler = null;
  let confirmResolve = null;
  const state = {lang: initialLanguage(), user: null, csrf: null, config: null, view: 'overview', filters: {}, authNotice: '', busy: false};

  function initialLanguage() {
    const cookie = document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith('akber_language='));
    const storedCookie = cookie ? cookie.split('=')[1] : '';
    if (storedCookie === 'ru' || storedCookie === 'en') return storedCookie;
    try { const stored = localStorage.getItem('akber_language'); if (stored === 'ru' || stored === 'en') return stored; } catch (_) { /* Storage may be disabled. */ }
    for (const locale of navigator.languages || [navigator.language]) { const lang = String(locale).toLowerCase().split('-')[0]; if (lang === 'ru' || lang === 'en') return lang; }
    return 'ru';
  }
  function t(key, values = {}) {
    const pair = COPY[key] || STATUS[key];
    let text = pair ? pair[state.lang === 'ru' ? 0 : 1] : String(key || '');
    Object.entries(values).forEach(([name, value]) => { text = text.replaceAll('{' + name + '}', String(value)); });
    return text;
  }
  function el(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    Object.entries(attributes || {}).forEach(([key, value]) => {
      if (value === undefined || value === null || value === false) return;
      if (key === 'class') element.className = value;
      else if (key === 'text') element.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2).toLowerCase(), value);
      else if (['checked', 'disabled', 'required', 'selected', 'hidden', 'multiple'].includes(key)) element[key] = Boolean(value);
      else if (key === 'value') element.value = String(value);
      else element.setAttribute(key, value === true ? '' : String(value));
    });
    children.flat(Infinity).forEach(child => { if (child !== null && child !== undefined && child !== false) element.append(child instanceof Node ? child : document.createTextNode(String(child))); });
    return element;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
    (ICONS[name] || ICONS.document).forEach(d => { const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', d); svg.append(p); });
    return svg;
  }
  function button(label, handler, style = '', symbol = null, attributes = {}) {
    return el('button', {type: 'button', class: 'button ' + style, onclick: handler, ...attributes}, symbol ? icon(symbol) : null, label);
  }
  function iconButton(label, handler, symbol, style = '') { return button('', handler, 'icon-only ' + style, symbol, {'aria-label': label, title: label}); }
  function link(label, href, style = '', symbol = null, external = false) {
    return el('a', {href, class: 'button ' + style, ...(external ? {target: '_blank', rel: 'noopener noreferrer'} : {})}, symbol ? icon(symbol) : null, label);
  }
  function brand() { return el('a', {class: 'brand', href: '/' + state.lang + '/'}, el('span', {class: 'brand-mark'}, el('img', {src: '/assets/favicon.svg', alt: '', width: 31, height: 31})), el('span', {class: 'brand-name'}, el('strong', {}, 'AKBER IMPEX'), el('span', {}, t('recruitment')))); }
  function languagePicker() {
    const select = el('select', {'aria-label': t('language')}, el('option', {value: 'ru'}, 'RU'), el('option', {value: 'en'}, 'EN'));
    select.value = state.lang;
    select.addEventListener('change', async () => {
      const newLanguage = select.value;
      if (!(await mayDiscardPage())) { select.value = state.lang; return; }
      state.lang = newLanguage; document.documentElement.lang = newLanguage;
      try { localStorage.setItem('akber_language', newLanguage); } catch (_) { /* Preference still persists in the cookie. */ }
      document.cookie = 'akber_language=' + newLanguage + '; Path=/; Max-Age=31536000; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
      closeModal(true); render();
    });
    return el('label', {class: 'language-picker'}, el('span', {}, t('language')), select);
  }
  function avatar(name, photo, large = false) {
    const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] || '').join('').toUpperCase();
    const result = el('span', {class: 'avatar', 'aria-hidden': 'true'}, initials);
    if (photo && photo.id) {
      const img = el('img', {src: fileUrl(photo), alt: '', loading: large ? 'eager' : 'lazy'});
      img.addEventListener('error', () => result.replaceChildren(document.createTextNode(initials)), {once: true});
      result.replaceChildren(img);
    }
    return result;
  }
  function statusBadge(value) { return el('span', {class: 'badge ' + (Object.hasOwn(STATUS, value) ? value : '')}, t(value)); }
  function date(value, time = false) {
    if (!value) return '—'; const parsed = new Date(value); if (Number.isNaN(parsed.getTime())) return '—';
    return new Intl.DateTimeFormat(state.lang === 'ru' ? 'ru-RU' : 'en-GB', {day: 'numeric', month: 'short', year: 'numeric', ...(time ? {hour: '2-digit', minute: '2-digit'} : {})}).format(parsed);
  }
  function count(value) { return new Intl.NumberFormat(state.lang === 'ru' ? 'ru-RU' : 'en-GB').format(Number(value) || 0); }
  function jobName(job) { return job['title_' + state.lang] || job.title_ru || job.title_en || t('job'); }
  function applicationJobName(record) { return record['job_title_' + state.lang] || record.job_title_ru || record.job_title_en || t('job'); }
  function fileUrl(file) { return '/api/files/' + encodeURIComponent(String(file.id)); }
  function formatSize(size) { return Number(size) >= 1048576 ? (Number(size) / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.ceil((Number(size) || 0) / 1024)) + ' KB'; }
  function salary(job) {
    const money = amount => new Intl.NumberFormat(state.lang === 'ru' ? 'ru-RU' : 'en-GB', {style: 'currency', currency: ['RUB', 'USD', 'EUR', 'INR'].includes(job.currency) ? job.currency : 'RUB', maximumFractionDigits: 0}).format(amount);
    if (job.salary_min != null && job.salary_max != null) return money(job.salary_min) + ' – ' + money(job.salary_max);
    if (job.salary_min != null) return t('from_amount', {amount: money(job.salary_min)});
    if (job.salary_max != null) return t('to_amount', {amount: money(job.salary_max)});
    return t('negotiable');
  }
  function toast(text, isError = false) { clearTimeout(toastTimer); toastElement.textContent = text; toastElement.className = 'toast' + (isError ? ' error' : ''); toastElement.hidden = false; toastTimer = setTimeout(() => { toastElement.hidden = true; }, isError ? 9000 : 5500); }
  function notice(text, type = '') { return el('div', {class: 'notice ' + type, role: type === 'error' ? 'alert' : 'status'}, text); }
  function info(text) { return el('div', {class: 'info-note'}, icon('info'), el('p', {}, text)); }
  function loading() { return el('div', {class: 'loading-area', role: 'status'}, el('span', {class: 'loader', 'aria-hidden': 'true'}), t('loading')); }
  function empty(title, description, symbol = 'document', action = null) { return el('div', {class: 'empty-state'}, el('span', {class: 'empty-icon'}, icon(symbol)), el('h2', {}, title), el('p', {}, description), action); }
  function field(label, name, value = '', options = {}) {
    const {type = 'text', help = '', textarea = false, choices = null, class: extraClass = '', ...attrs} = options;
    const id = 'field-' + (++nextFieldId);
    let input;
    if (choices) { input = el('select', {name, id, ...attrs}, choices.map(option => el('option', {value: option.value}, option.label))); input.value = value == null ? '' : String(value); }
    else if (textarea) input = el('textarea', {name, id, rows: 4, ...attrs}, value == null ? '' : value);
    else input = el('input', {name, id, type, value: value == null ? '' : value, ...attrs});
    if (help) input.setAttribute('aria-describedby', id + '-help');
    return el('label', {class: 'field ' + extraClass, for: id}, el('span', {}, label, attrs.required ? el('span', {class: 'required', 'aria-hidden': 'true'}, '*') : null), input, help ? el('span', {class: 'field-help', id: id + '-help'}, help) : null);
  }
  function passwordField(label, name, options = {}) {
    const wrapper = field(label, name, '', {type: 'password', maxlength: 128, ...options});
    const input = wrapper.querySelector('input');
    const reveal = el('button', {type: 'button', 'aria-label': t('show') + ': ' + label, 'aria-pressed': 'false', onclick: () => {
      const visible = input.type === 'password'; input.type = visible ? 'text' : 'password'; reveal.textContent = t(visible ? 'hide' : 'show'); reveal.setAttribute('aria-pressed', String(visible)); reveal.setAttribute('aria-label', t(visible ? 'hide' : 'show') + ': ' + label);
    }}, t('show'));
    const passwordWrapper = el('div', {class: 'password-wrap'});
    input.replaceWith(passwordWrapper);
    passwordWrapper.append(input, reveal);
    return wrapper;
  }
  function choices(values, first) { return [...(first ? [{value: '', label: first}] : []), ...values.map(value => ({value, label: t(value)}))]; }
  function value(form, name) { return String(form.elements.namedItem(name)?.value || '').trim(); }
  function formError() { return el('div', {class: 'notice error', role: 'alert', tabindex: '-1', hidden: true}); }
  function showFormError(form, target, error) {
    if (!form.isConnected) return;
    target.textContent = error instanceof Error ? errorMessage(error) : String(error); target.hidden = false;
    form.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
    if (error.fields && typeof error.fields === 'object') Object.keys(error.fields).forEach(name => form.elements.namedItem(name)?.setAttribute('aria-invalid', 'true'));
    target.focus();
  }
  function markDirty(form) { form.dataset.dirty = 'false'; form.addEventListener('input', () => { form.dataset.dirty = 'true'; }); form.addEventListener('change', () => { form.dataset.dirty = 'true'; }); return form; }
  async function submitForm(form, submit, errors, action) {
    if (form.dataset.submitting === 'true') return;
    errors.hidden = true; form.dataset.submitting = 'true'; const previous = submit.textContent;
    const disabledStates = Array.from(form.elements).map(control => ({control, disabled: control.disabled}));
    disabledStates.forEach(({control}) => { control.disabled = true; }); submit.textContent = t('saving');
    try { await action(); } catch (error) { showFormError(form, errors, error); }
    finally { form.dataset.submitting = 'false'; disabledStates.forEach(({control, disabled}) => { control.disabled = disabled; }); submit.textContent = previous; }
  }
  function validation(message) { const error = new Error(message); error.code = 'local_validation'; return error; }
  function errorMessage(error) {
    if (error.code === 'local_validation') return error.message;
    const codes = {invalid_credentials: 'error_auth', login_failed: 'error_auth', authentication_required: 'session_expired', unauthorized: 'session_expired', auth_required: 'session_expired',
      csrf_failed: 'error_csrf', forbidden: 'error_forbidden', admin_required: 'error_forbidden', role_required: 'error_forbidden',
      validation_error: 'error_validation', invalid_request: 'error_validation', email_exists: 'error_email', email_in_use: 'error_email', duplicate_email: 'error_email',
      not_found: 'error_missing', rate_limited: 'error_rate', server_busy: 'error_busy', invalid_setup_token: 'error_setup', setup_unavailable: 'error_setup', setup_complete: 'error_setup',
      account_disabled: 'error_inactive', inactive_account: 'error_inactive', invalid_password: 'error_password', incorrect_password: 'error_password',
      publish_incomplete: 'publication_required', incomplete_translation: 'publication_required', translation_required: 'publication_required', invalid_salary: 'salary_invalid', invalid_salary_range: 'salary_invalid', setup_disabled: 'error_setup', network_error: 'error_connection', timeout: 'error_timeout'};
    if (codes[error.code]) return t(codes[error.code]);
    if (error.status === 401) return t('error_auth'); if (error.status === 403) return t('error_forbidden');
    if (error.status === 404) return t('error_missing'); if (error.status === 409) return t('error_conflict');
    if (error.status === 422 || error.status === 400) return t('error_validation'); if (error.status === 429) return t('error_rate');
    if (error.status >= 500) return t('error_server');
    return t('error_generic');
  }
  async function api(path, options = {}) {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 25000);
    const method = options.method || 'GET';
    const headers = {Accept: 'application/json'};
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET' && state.csrf) headers['X-CSRF-Token'] = state.csrf;
    try {
      const response = await fetch(path, {method, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal, ...(options.body !== undefined ? {body: JSON.stringify(options.body)} : {})});
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error?.message || 'Request failed'); error.status = response.status; error.code = data.error?.code; error.fields = data.error?.fields;
        if (response.status === 401 && state.user && error.code !== 'invalid_credentials') { state.user = null; state.csrf = null; state.filters = {}; state.jobOptions = null; state.authNotice = t('session_expired'); closeModal(true); render(); }
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') { error.code = 'timeout'; }
      else if (!error.status && error instanceof TypeError) error.code = 'network_error';
      throw error;
    } finally { clearTimeout(timeout); }
  }
  function query(filters = {}) { const params = new URLSearchParams(); Object.entries(filters).forEach(([key, val]) => { if (val !== '' && val !== null && val !== undefined) params.set(key, String(val)); }); return '?' + params.toString(); }
  function currentFilters(view) { if (!state.filters[view]) state.filters[view] = {q: '', status: '', type: '', job_id: '', page: 1, page_size: 20}; return state.filters[view]; }

  function closeModal(force = false) {
    if (force && confirmResolve) { const finish = confirmResolve; confirmResolve = null; confirmModal.close(); confirmModal.replaceChildren(); finish(false); }
    if (force && !confirmModal.open) document.body.classList.remove('modal-open');
    if (!modal.open) return;
    if (!force && modalCloseHandler) { modalCloseHandler(); return; }
    modalSequence++; modal.close(); modal.replaceChildren(); modalCloseHandler = null;
    if (!confirmModal.open) document.body.classList.remove('modal-open');
  }
  function openModal(title, content, options = {}) {
    modalSequence++; modal.className = 'modal' + (options.wide ? ' wide' : '');
    const close = iconButton(t('close'), () => closeModal(), 'close', 'ghost');
    const heading = el('div', {class: 'modal-header'}, el('div', {}, el('h2', {id: 'modal-title'}, title), options.subtitle ? el('p', {}, options.subtitle) : null), close);
    modal.replaceChildren(heading, el('div', {class: 'modal-body'}, content));
    modalCloseHandler = async () => {
      if (modal.querySelector('form[data-submitting="true"]')) return;
      if (modal.querySelector('form[data-dirty="true"]')) {
        const confirmed = await confirmAction({title: t('unsaved_title'), description: t('unsaved_desc'), confirmText: t('discard'), cancelText: t('keep_editing'), requireCheck: false, destructive: false});
        if (!confirmed) return;
      }
      closeModal(true);
    };
    if (!modal.open) modal.showModal();
    document.body.classList.add('modal-open');
    return modalSequence;
  }
  function confirmAction({title, description, name = '', confirmText = t('delete_permanent'), cancelText = t('cancel'), requireCheck = true, destructive = true}) {
    if (confirmResolve) confirmResolve(false);
    return new Promise(resolve => {
      confirmResolve = resolve;
      const finish = answer => { if (!confirmResolve) return; const done = confirmResolve; confirmResolve = null; confirmModal.close(); confirmModal.replaceChildren(); if (!modal.open) document.body.classList.remove('modal-open'); done(answer); };
      const submit = button(confirmText, () => finish(true), destructive ? 'danger' : '', null, {disabled: requireCheck});
      const checkbox = el('input', {type: 'checkbox', onchange: event => { submit.disabled = !event.target.checked; }});
      confirmModal.replaceChildren(iconButton(t('close'), () => finish(false), 'close', 'ghost'), el('h2', {id: 'confirm-title'}, title), name ? el('p', {class: 'confirm-name'}, name) : null, el('p', {}, description), requireCheck ? el('label', {class: 'checkbox-field'}, checkbox, el('span', {}, t('confirm_delete'))) : null, el('div', {class: 'form-actions'}, button(cancelText, () => finish(false), 'secondary', null, {autofocus: true}), submit));
      confirmModal.oncancel = event => { event.preventDefault(); finish(false); };
      if (!confirmModal.open) confirmModal.showModal(); document.body.classList.add('modal-open');
    });
  }
  async function mayDiscardPage() {
    if (document.querySelector('form[data-submitting="true"]')) return false;
    if (document.querySelector('form[data-dirty="true"]')) return confirmAction({title: t('unsaved_title'), description: t('unsaved_desc'), confirmText: t('discard'), cancelText: t('keep_editing'), requireCheck: false, destructive: false});
    return true;
  }
  modal.addEventListener('cancel', event => { event.preventDefault(); closeModal(); });
  window.addEventListener('beforeunload', event => { if (document.querySelector('form[data-dirty="true"]')) { event.preventDefault(); event.returnValue = ''; } });

  async function logout() {
    if (!(await mayDiscardPage())) return;
    try { await api('/api/auth/logout', {method: 'POST', body: {}}); state.user = null; state.csrf = null; state.filters = {}; state.jobOptions = null; state.authNotice = ''; closeModal(true); render(); }
    catch (error) { toast(errorMessage(error), true); }
  }
  function renderAuth() {
    const setup = Boolean(state.config?.setup_required) && !state.user;
    const blocked = Boolean(state.user && state.user.role !== 'admin');
    const aside = el('aside', {class: 'auth-aside'}, brand(), el('div', {class: 'auth-pitch'}, el('h1', {}, t('auth_pitch')), el('p', {}, t('auth_pitch_desc')), el('ul', {class: 'auth-benefits'}, [1, 2, 3].map(i => el('li', {}, icon('check'), t('auth_benefit_' + i))))), el('small', {}, t('auth_private')));
    const card = el('section', {class: 'auth-card' + (blocked ? ' account-blocked' : '')});
    if (blocked) {
      card.append(el('span', {class: 'empty-icon'}, icon('lock')), el('h2', {}, t('blocked_title')), el('p', {class: 'auth-description'}, t('blocked_desc')), link(t('candidate_portal'), '/' + state.lang + '/account', 'full'), button(t('logout'), logout, 'secondary full'));
    } else {
      card.append(el('p', {class: 'eyebrow'}, t(setup ? 'setup' : 'team_only')), el('h2', {}, t(setup ? 'setup_title' : 'login_title')), el('p', {class: 'auth-description'}, t(setup ? 'setup_desc' : 'login_desc')));
      if (state.authNotice) card.append(notice(state.authNotice, 'warning'));
      const errors = formError();
      const form = el('form', {autocomplete: 'on'}, errors);
      if (setup) form.append(passwordField(t('setup_token'), 'token', {required: true, maxlength: 256, autocomplete: 'off', help: t('setup_help')}), field(t('name'), 'name', '', {required: true, minlength: 2, maxlength: 120, autocomplete: 'name'}));
      form.append(field(t('email'), 'email', '', {type: 'email', required: true, maxlength: 254, autocomplete: 'username'}), passwordField(t('password'), 'password', {required: true, minlength: setup ? 12 : 1, autocomplete: setup ? 'new-password' : 'current-password', help: setup ? t('password_help') : ''}));
      if (setup) form.append(passwordField(t('confirm_password'), 'password_confirm', {required: true, minlength: 12, autocomplete: 'new-password'}));
      const submit = button(t(setup ? 'setup' : 'login'), null, 'full', null, {type: 'submit'}); form.append(submit);
      form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, submit, errors, async () => {
        if (setup && value(form, 'password') !== value(form, 'password_confirm')) throw validation(t('password_mismatch'));
        const body = {email: value(form, 'email'), password: value(form, 'password')};
        if (setup) Object.assign(body, {token: value(form, 'token'), name: value(form, 'name')});
        const session = await api(setup ? '/api/setup' : '/api/auth/login', {method: 'POST', body});
        state.user = session.user; state.csrf = session.csrf_token; state.authNotice = ''; if (state.config) state.config.setup_required = false;
        form.reset(); history.replaceState(null, '', '/admin' + (location.hash || '#overview')); render();
      }); });
      card.append(form);
    }
    const main = el('main', {class: 'auth-main', id: 'main-content'}, el('div', {class: 'auth-top'}, el('a', {href: '/' + state.lang + '/'}, t('public_site')), languagePicker()), card, el('p', {class: 'auth-footer'}, t('auth_footer')));
    app.replaceChildren(el('div', {class: 'auth-layout'}, aside, main));
  }

  function setNavigation(open) {
    document.body.classList.toggle('nav-open', open); document.getElementById('open-navigation')?.setAttribute('aria-expanded', String(open));
    if (open) document.querySelector('.sidebar-close')?.focus();
  }
  async function navigate(view, overrides = null) {
    if (!(await mayDiscardPage())) return;
    closeModal(true); setNavigation(false);
    if (overrides) Object.assign(currentFilters(view), overrides, {page: 1});
    state.view = VIEWS.includes(view) ? view : 'overview';
    if (location.hash.slice(1) !== state.view) history.pushState(null, '', '/admin#' + state.view);
    renderView();
  }
  function renderShell() {
    const nav = el('nav', {class: 'side-nav', 'aria-label': t('admin')}, VIEWS.map(view => el('a', {href: '/admin#' + view, 'data-view': view, onclick: event => { event.preventDefault(); navigate(view); }}, icon(view), t(view))));
    const sidebar = el('aside', {class: 'sidebar', id: 'admin-navigation'}, iconButton(t('close_menu'), () => setNavigation(false), 'close', 'ghost sidebar-close'), brand(), el('p', {class: 'sidebar-label'}, t('workspace')), nav, el('div', {class: 'sidebar-bottom'}, el('a', {href: '/' + state.lang + '/', target: '_blank', rel: 'noopener noreferrer'}, icon('globe'), t('public_site')), el('p', {}, 'AKBER IMPEX', el('br'), t('team_only'))));
    const menu = iconButton(t('open_menu'), () => setNavigation(true), 'menu', 'ghost mobile-menu'); menu.id = 'open-navigation'; menu.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-controls', 'admin-navigation');
    const topbar = el('header', {class: 'topbar'}, el('div', {class: 'topbar-title'}, menu, icon('shield'), el('span', {}, t('admin'))), el('div', {class: 'topbar-actions'}, languagePicker(), el('div', {class: 'user-summary'}, avatar(state.user.name), el('div', {}, el('strong', {}, state.user.name), el('span', {}, t('administrator')))), button(t('logout'), logout, 'ghost logout-button', 'logout', {'aria-label': t('logout')})));
    const content = el('main', {id: 'main-content', class: 'main-content', tabindex: '-1'});
    app.replaceChildren(sidebar, el('button', {class: 'nav-scrim', type: 'button', 'aria-label': t('close_menu'), tabindex: '-1', onclick: () => setNavigation(false)}), el('div', {class: 'workspace'}, topbar, content));
    state.view = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : state.view;
    renderView();
  }
  function render() {
    viewSequence++; document.documentElement.lang = state.lang; document.title = 'AKBER IMPEX — ' + t('admin'); setNavigation(false);
    if (state.user?.role === 'admin') renderShell(); else renderAuth();
  }
  function heading(view, action) { return el('div', {class: 'view-heading'}, el('div', {}, el('p', {class: 'eyebrow'}, 'AKBER IMPEX / ' + t('workspace')), el('h1', {}, t(view)), el('p', {}, t(view + '_desc'))), action ? el('div', {class: 'heading-actions'}, action) : null); }
  async function renderView() {
    if (state.user?.role !== 'admin') return;
    const view = state.view; const sequence = ++viewSequence; const main = document.getElementById('main-content');
    if (!main) return;
    document.title = t(view) + ' — AKBER IMPEX';
    document.querySelectorAll('[data-view]').forEach(item => { if (item.dataset.view === view) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current'); });
    const action = view === 'jobs' ? button(t('new_job'), () => jobEditor(), '', 'plus') : view === 'candidates' ? button(t('new_candidate'), () => candidateEditor(), '', 'plus') : button(t('refresh'), async () => { if (await mayDiscardPage()) renderView(); }, 'secondary');
    const content = el('div', {id: 'view-content'}, loading()); main.replaceChildren(heading(view, action), content);
    try {
      const renderers = {overview: renderOverview, jobs: renderJobs, candidates: renderCandidates, applications: renderApplications, enquiries: renderEnquiries, settings: renderSettings, audit: renderAudit};
      await renderers[view](content, () => sequence === viewSequence && state.user?.role === 'admin');
    } catch (error) {
      if (sequence !== viewSequence || !content.isConnected) return;
      content.replaceChildren(el('section', {class: 'card card-pad'}, notice(errorMessage(error), 'error'), button(t('retry'), () => renderView(), 'secondary')));
    }
  }
  window.addEventListener('popstate', async () => {
    const requested = location.hash.slice(1);
    if (state.user?.role !== 'admin') return;
    if (!(await mayDiscardPage())) { history.pushState(null, '', '/admin#' + state.view); return; }
    closeModal(true); state.view = VIEWS.includes(requested) ? requested : 'overview'; setNavigation(false); renderView();
  });
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && document.body.classList.contains('nav-open')) { setNavigation(false); document.getElementById('open-navigation')?.focus(); } });

  function listCell(label, content, className = '') { return el('td', {'data-label': label, class: className}, content instanceof Node ? content : el('span', {class: 'cell-value'}, content == null || content === '' ? '—' : content)); }
  function primaryCell(label, title, subtitle, click) {
    return listCell(label, el('div', {}, click ? el('button', {type: 'button', class: 'text-button', onclick: click}, title) : el('strong', {}, title), subtitle ? el('small', {class: 'muted'}, subtitle) : null), 'primary-cell');
  }
  function recordTable(headers, rows) { return el('div', {class: 'table-scroll'}, el('table', {class: 'data-table'}, el('thead', {}, el('tr', {}, headers.map(text => el('th', {scope: 'col'}, text)))), el('tbody', {}, rows))); }
  function listCard(view, list, headers, rows, options = {}) {
    const filters = currentFilters(view); const filtered = Boolean(filters.q || filters.status || filters.type || filters.job_id);
    const card = el('section', {class: 'card table-card'});
    if (!list.items.length) {
      card.append(empty(t(filtered ? 'no_results' : view + '_empty'), t(filtered ? 'no_results_desc' : view + '_empty_desc'), view, filtered ? button(t('clear'), () => { state.filters[view] = null; renderView(); }, 'secondary') : options.emptyAction));
      return card;
    }
    card.append(el('div', {class: 'table-intro'}, el('span', {}, t('records', {count: count(list.total)})), el('span', {}, t('page_of', {page: count(list.page), pages: count(Math.max(1, Math.ceil(list.total / list.page_size)))}))), recordTable(headers, rows));
    const previous = button(t('previous'), () => { filters.page = Math.max(1, filters.page - 1); renderView(); }, 'secondary small', null, {disabled: list.page <= 1});
    const next = button(t('next'), () => { filters.page++; renderView(); }, 'secondary small', null, {disabled: list.page * list.page_size >= list.total});
    card.append(el('div', {class: 'pagination'}, el('span', {}, t('range', {from: count((list.page - 1) * list.page_size + 1), to: count(Math.min(list.page * list.page_size, list.total)), total: count(list.total)})), el('div', {class: 'pagination-actions'}, previous, next)));
    return card;
  }
  async function getList(view) {
    const filters = currentFilters(view);
    const params = {page: filters.page, page_size: filters.page_size};
    if (view !== 'audit') params.q = filters.q;
    if (['jobs', 'applications', 'enquiries'].includes(view)) params.status = filters.status;
    if (view === 'applications') params.job_id = filters.job_id;
    if (view === 'enquiries') params.type = filters.type;
    let result = await api('/api/admin/' + view + query(params));
    if (result.total > 0 && !result.items.length && filters.page > 1) { filters.page = Math.max(1, Math.ceil(result.total / filters.page_size)); params.page = filters.page; result = await api('/api/admin/' + view + query(params)); }
    return result;
  }
  function filterForm(view, options = {}) {
    const filters = currentFilters(view);
    const form = el('form', {class: 'filter-bar', role: 'search', 'aria-label': t('search') + ': ' + t(view)}, field(t('search'), 'q', filters.q, {type: 'search', maxlength: 200, placeholder: t(view + '_search'), class: 'search-field', autocomplete: 'off'}));
    if (options.statuses) form.append(field(t('status'), 'status', filters.status, {choices: choices(options.statuses, t('all_statuses'))}));
    if (options.types) form.append(field(t('type'), 'type', filters.type, {choices: choices(options.types, t('all_types'))}));
    if (options.jobs) form.append(field(t('job'), 'job_id', filters.job_id, {choices: [{value: '', label: t('all_jobs')}, ...options.jobs.map(job => ({value: job.id, label: jobName(job)}))]}));
    form.append(button(t('filter'), null, 'secondary', 'search', {type: 'submit'}));
    if (filters.q || filters.status || filters.type || filters.job_id) form.append(button(t('clear'), () => { state.filters[view] = null; renderView(); }, 'ghost'));
    form.addEventListener('submit', event => { event.preventDefault(); filters.q = value(form, 'q'); if (options.statuses) filters.status = value(form, 'status'); if (options.types) filters.type = value(form, 'type'); if (options.jobs) filters.job_id = value(form, 'job_id'); filters.page = 1; renderView(); });
    return form;
  }
  async function allJobOptions() {
    if (state.jobOptions && Date.now() - state.jobOptionsAt < 60000) return state.jobOptions;
    const result = []; let page = 1; let total = 0;
    do { const batch = await api('/api/admin/jobs' + query({page, page_size: 50})); result.push(...batch.items); total = batch.total; if (!batch.items.length) break; page++; } while (result.length < total);
    state.jobOptions = result; state.jobOptionsAt = Date.now(); return result;
  }
  function invalidateJobs() { state.jobOptions = null; }

  function applicationRow(record, compact = false) {
    const profile = record.candidate || {};
    const cells = [primaryCell(t('candidate'), profile.name || t('candidate'), profile.email || '', () => applicationDetail(record.id)),
      listCell(t('job'), el('span', {class: 'cell-value'}, applicationJobName(record), record.job_city ? el('small', {class: 'muted record-subtitle'}, record.job_city) : null)),
      listCell(t('status'), statusBadge(record.status)), listCell(t('applied_at'), date(record.created_at))];
    if (!compact) cells.push(listCell(t('view'), button(t('view'), () => applicationDetail(record.id), 'secondary small'), 'actions-cell'));
    return el('tr', {}, cells);
  }
  async function renderOverview(content, active) {
    const data = await api('/api/admin/overview'); if (!active()) return;
    const metrics = [{key: 'total_jobs', value: data.jobs_total, icon: 'jobs'}, {key: 'published_jobs', value: data.jobs_published, icon: 'globe'}, {key: 'total_candidates', value: data.candidates_total, icon: 'candidates'}, {key: 'total_applications', value: data.applications_total, icon: 'applications'}, {key: 'new_enquiries', value: data.enquiries_new, icon: 'enquiries'}];
    const metricCards = el('section', {class: 'metrics', 'aria-label': t('overview')}, metrics.map(metric => el('article', {class: 'card metric-card'}, el('span', {class: 'metric-icon'}, icon(metric.icon)), el('div', {class: 'metric-value count-number'}, count(metric.value)), el('p', {class: 'metric-label'}, t(metric.key)))));
    const pipeline = el('section', {class: 'card card-pad'}, el('div', {class: 'card-heading'}, el('h2', {}, t('pipeline'))));
    const total = Math.max(1, Number(data.applications_total) || 0);
    APPLICATION_STATUSES.forEach(status => { const amount = Number(data.applications_by_status?.[status]) || 0; pipeline.append(el('div', {class: 'pipeline-item'}, el('span', {}, t(status)), el('strong', {class: 'count-number'}, count(amount)), el('progress', {max: total, value: amount, 'aria-label': t(status) + ': ' + count(amount)}))); });
    const quick = el('section', {class: 'card card-pad'}, el('div', {class: 'card-heading'}, el('h2', {}, t('quick_actions'))), el('div', {class: 'quick-actions'},
      el('button', {type: 'button', class: 'quick-action', onclick: () => jobEditor()}, icon('jobs'), el('div', {}, el('strong', {}, t('new_job')), el('span', {}, t('new_job_desc')))),
      el('button', {type: 'button', class: 'quick-action', onclick: () => candidateEditor()}, icon('candidates'), el('div', {}, el('strong', {}, t('new_candidate')), el('span', {}, t('new_candidate_desc')))),
      el('button', {type: 'button', class: 'quick-action', onclick: () => navigate('enquiries', {status: 'new'})}, icon('enquiries'), el('div', {}, el('strong', {}, t('review_enquiries')), el('span', {}, t('review_enquiries_desc'))))));
    const recent = el('section', {class: 'card table-card'}, el('div', {class: 'table-intro'}, el('h2', {class: 'table-title'}, t('recent_applications')), button(t('view_all'), () => navigate('applications'), 'secondary small')));
    recent.append(data.recent_applications?.length ? recordTable([t('candidate'), t('job'), t('status'), t('applied_at')], data.recent_applications.map(record => applicationRow(record, true))) : empty(t('overview_empty'), t('overview_empty_desc'), 'applications', button(t('new_job'), () => jobEditor(), 'secondary', 'plus')));
    content.replaceChildren(metricCards, el('div', {class: 'overview-grid'}, pipeline, quick), recent);
  }
  async function renderJobs(content, active) {
    const list = await getList('jobs'); if (!active()) return;
    const rows = list.items.map(job => el('tr', {},
      primaryCell(t('job'), jobName(job), t(job.category) + ' · ' + t(job.employment_type), () => jobEditor(job)),
      listCell(t('city'), el('span', {class: 'cell-value'}, job.city + (job.country_code ? ' · ' + job.country_code : ''), el('small', {class: 'muted record-subtitle'}, t(job.remote_mode)))),
      listCell(t('status'), el('span', {class: 'cell-value'}, statusBadge(job.status), job.valid_until && new Date(job.valid_until) < new Date() ? el('small', {class: 'muted record-subtitle'}, t('expired')) : null)),
      listCell(t('applications'), el('button', {type: 'button', class: 'text-button count-number', onclick: () => navigate('applications', {job_id: job.id, status: '', q: ''}), 'aria-label': t('applications') + ': ' + jobName(job)}, count(job.applications_count))),
      listCell(t('updated'), date(job.updated_at)),
      listCell(t('edit'), el('div', {class: 'row-actions'}, iconButton(t('edit') + ': ' + jobName(job), () => jobEditor(job), 'edit', 'secondary'), iconButton(t('delete') + ': ' + jobName(job), () => deleteJob(job), 'delete', 'danger-soft')), 'actions-cell')));
    content.replaceChildren(filterForm('jobs', {statuses: JOB_STATUSES}), listCard('jobs', list, [t('job'), t('city'), t('status'), t('applications'), t('updated'), t('action')], rows, {emptyAction: button(t('new_job'), () => jobEditor(), '', 'plus')}));
  }
  async function renderCandidates(content, active) {
    const list = await getList('candidates'); if (!active()) return;
    const rows = list.items.map(profile => el('tr', {}, primaryCell(t('candidate'), profile.name, profile.headline || profile.email, () => candidateDetail(profile.id)),
      listCell(t('email'), profile.email), listCell(t('city'), profile.city || t('no_information')),
      listCell(t('account'), statusBadge(profile.active === false ? 'inactive' : 'active')),
      listCell(t('created_at'), date(profile.created_at)), listCell(t('action'), el('div', {class: 'row-actions'}, button(t('view'), () => candidateDetail(profile.id), 'secondary small'), iconButton(t('edit') + ': ' + profile.name, () => candidateEditor(profile), 'edit', 'ghost')), 'actions-cell')));
    content.replaceChildren(filterForm('candidates'), listCard('candidates', list, [t('candidate'), t('email'), t('city'), t('account'), t('created_at'), t('action')], rows, {emptyAction: button(t('new_candidate'), () => candidateEditor(), '', 'plus')}));
  }
  async function renderApplications(content, active) {
    const [list, jobs] = await Promise.all([getList('applications'), allJobOptions()]); if (!active()) return;
    content.replaceChildren(filterForm('applications', {statuses: APPLICATION_STATUSES, jobs}), listCard('applications', list, [t('candidate'), t('job'), t('status'), t('applied_at'), t('action')], list.items.map(record => applicationRow(record))));
  }
  async function renderEnquiries(content, active) {
    const list = await getList('enquiries'); if (!active()) return;
    const rows = list.items.map(record => el('tr', {}, primaryCell(t('name'), record.name, record.email, () => enquiryDetail(record)),
      listCell(t('company'), record.company || t('no_information')), listCell(t('type'), t(record.type)), listCell(t('status'), statusBadge(record.status)),
      listCell(t('received_at'), date(record.created_at)), listCell(t('action'), button(t('view'), () => enquiryDetail(record), 'secondary small'), 'actions-cell')));
    content.replaceChildren(filterForm('enquiries', {statuses: ENQUIRY_STATUSES, types: ['employer', 'general']}), listCard('enquiries', list, [t('name'), t('company'), t('type'), t('status'), t('received_at'), t('action')], rows));
  }
  function auditLabel(action) {
    const labels = {
      'job.created': ['Вакансия создана', 'Job created'], 'job.updated': ['Вакансия обновлена', 'Job updated'], 'job.deleted': ['Вакансия удалена', 'Job deleted'],
      'candidate.created': ['Кандидат создан', 'Candidate created'], 'candidate.updated': ['Кандидат обновлён', 'Candidate updated'], 'candidate.deleted': ['Кандидат удалён', 'Candidate deleted'],
      'application.updated': ['Отклик обновлён', 'Application updated'], 'enquiry.updated': ['Обращение обновлено', 'Enquiry updated'], 'enquiry.deleted': ['Обращение удалено', 'Enquiry deleted'],
      'settings.updated': ['Настройки обновлены', 'Settings updated'], 'admin.created': ['Администратор создан', 'Administrator created'],
      'password.changed': ['Пароль изменён', 'Password changed'], 'auth.login': ['Вход в систему', 'Signed in'], 'auth.logout': ['Выход из системы', 'Signed out'],
      'job.removed': ['Вакансия удалена', 'Job deleted'], 'candidate.removed': ['Кандидат удалён', 'Candidate deleted'],
      'enquiry.removed': ['Обращение удалено', 'Enquiry deleted'], 'application.reviewed': ['Отклик рассмотрен', 'Application reviewed'],
      'admin.setup': ['Администратор создан', 'Administrator created'], 'admin.login': ['Вход администратора', 'Administrator signed in'],
      'admin.password_changed': ['Пароль администратора изменён', 'Administrator password changed']
    };
    const normalized = String(action).replaceAll('_', '.'); const label = labels[action] || labels[normalized]; return label ? label[state.lang === 'ru' ? 0 : 1] : String(action);
  }
  async function renderAudit(content, active) {
    const list = await getList('audit'); if (!active()) return;
    const entityLabels = {job: 'job', candidate: 'candidate', application: 'applications', enquiry: 'enquiries', settings: 'settings', company: 'company', user: 'account', admin: 'administrator'};
    const rows = list.items.map(record => el('tr', {}, primaryCell(t('action'), auditLabel(record.action), '', null), listCell(t('entity'), el('span', {class: 'cell-value'}, t(entityLabels[record.entity_type] || record.entity_type), record.entity_id ? el('small', {class: 'muted record-subtitle record-id', title: String(record.entity_id)}, String(record.entity_id).slice(0, 12)) : null)), listCell(t('actor'), record.actor_name || t('system')), listCell(t('date'), date(record.created_at, true))));
    content.replaceChildren(listCard('audit', list, [t('action'), t('entity'), t('actor'), t('date')], rows));
  }

  function formActions(submit, extra = null) { return el('div', {class: 'form-actions' + (extra ? ' spread' : '')}, extra, el('div', {class: 'row-actions'}, button(t('cancel'), () => closeModal(), 'secondary'), submit)); }
  function sectionLegend(title, ...children) { return el('fieldset', {class: 'form-section'}, el('legend', {}, title), children); }
  function jobEditor(job = null) {
    const editing = Boolean(job); const record = job || {status: 'draft', currency: 'RUB', country_code: 'RU', employment_type: 'full_time', remote_mode: 'onsite', category: 'other'};
    const errors = formError(); const form = markDirty(el('form', {}, errors, el('p', {class: 'small-text muted'}, t('required_note'))));
    const languages = el('div', {class: 'language-content-grid'});
    ['ru', 'en'].forEach(lang => {
      const title = field(t('job_title'), 'title_' + lang, record['title_' + lang] || '', {required: true, minlength: 2, maxlength: 200, lang, autocomplete: 'off'});
      const description = field(t('description'), 'description_' + lang, record['description_' + lang] || '', {textarea: true, required: record.status === 'published', maxlength: 30000, lang, rows: 7}); description.querySelector('textarea').classList.add('large');
      languages.append(el('section', {class: 'language-panel'}, el('h3', {}, t(lang === 'ru' ? 'russian_content' : 'english_content')), title, description,
        field(t('requirements'), 'requirements_' + lang, record['requirements_' + lang] || '', {textarea: true, maxlength: 20000, lang, rows: 5})));
    });
    form.append(languages, el('div', {class: 'editor-note'}, info(t('job_publish_help'))));
    const categories = [...CATEGORIES]; if (record.category && !categories.includes(record.category)) categories.unshift(record.category);
    const details = el('div', {class: 'form-grid'},
      field(t('city'), 'city', record.city || '', {required: true, minlength: 2, maxlength: 120, autocomplete: 'address-level2'}),
      field(t('country_code'), 'country_code', record.country_code || 'RU', {required: true, minlength: 2, maxlength: 2, pattern: '[A-Za-z]{2}', autocapitalize: 'characters', autocomplete: 'country', help: t('country_help')}),
      field(t('category'), 'category', record.category || 'other', {required: true, choices: choices(categories)}),
      field(t('employment_type'), 'employment_type', record.employment_type || 'full_time', {required: true, choices: choices(['full_time', 'part_time', 'contract', 'temporary'])}),
      field(t('remote_mode'), 'remote_mode', record.remote_mode || 'onsite', {required: true, choices: choices(['onsite', 'hybrid', 'remote'])}),
      field(t('salary_min'), 'salary_min', record.salary_min ?? '', {type: 'number', min: 0, max: 999999999, step: '0.01', inputmode: 'decimal'}),
      field(t('salary_max'), 'salary_max', record.salary_max ?? '', {type: 'number', min: 0, max: 999999999, step: '0.01', inputmode: 'decimal'}),
      field(t('currency'), 'currency', record.currency || 'RUB', {choices: ['RUB', 'USD', 'EUR', 'INR'].map(value => ({value, label: value}))}),
      field(t('status'), 'status', record.status || 'draft', {choices: choices(JOB_STATUSES)}),
      field(t('valid_until'), 'valid_until', record.valid_until ? record.valid_until.slice(0, 10) : '', {type: 'date', help: t('valid_help'), class: 'span-full'}));
    form.append(sectionLegend(t('details'), details), el('p', {class: 'section-description'}, t('salary_help')));
    const statusInput = form.elements.namedItem('status');
    statusInput.addEventListener('change', () => {
      ['ru', 'en'].forEach(lang => { const input = form.elements.namedItem('description_' + lang); const required = statusInput.value === 'published'; input.required = required; const label = input.closest('label').querySelector('span'); const star = label.querySelector('.required'); if (required && !star) label.append(el('span', {class: 'required', 'aria-hidden': 'true'}, '*')); if (!required && star) star.remove(); });
    });
    const submit = button(t(editing ? 'save' : 'create'), null, '', null, {type: 'submit'});
    const actions = editing ? el('div', {class: 'row-actions'}, button(t('delete'), () => deleteJob(record), 'danger-soft', 'delete'), record.status === 'published' && (!record.valid_until || new Date(record.valid_until) > new Date()) ? link(t('preview'), '/' + state.lang + '/jobs/' + encodeURIComponent(record.slug), 'ghost', 'globe', true) : null) : null;
    form.append(formActions(submit, actions));
    form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, submit, errors, async () => {
      const body = Object.fromEntries(['title_ru', 'title_en', 'description_ru', 'description_en', 'requirements_ru', 'requirements_en', 'city', 'category', 'employment_type', 'remote_mode', 'currency', 'status'].map(key => [key, value(form, key)]));
      body.country_code = value(form, 'country_code').toUpperCase();
      body.salary_min = value(form, 'salary_min') === '' ? null : Number(value(form, 'salary_min'));
      body.salary_max = value(form, 'salary_max') === '' ? null : Number(value(form, 'salary_max'));
      body.valid_until = value(form, 'valid_until') || null;
      if (body.salary_min != null && body.salary_max != null && body.salary_min > body.salary_max) throw validation(t('salary_invalid'));
      if (body.status === 'published' && ['title_ru', 'title_en', 'description_ru', 'description_en'].some(key => body[key].length < 2)) throw validation(t('publication_required'));
      await api('/api/admin/jobs' + (editing ? '/' + encodeURIComponent(record.id) : ''), {method: editing ? 'PATCH' : 'POST', body});
      form.dataset.dirty = 'false'; invalidateJobs(); closeModal(true); toast(t(editing ? 'saved' : 'created')); renderView();
    }); });
    openModal(t(editing ? 'job_edit' : 'job_create'), form, {wide: true, subtitle: t('job_editor_desc')});
  }
  async function deleteJob(job) {
    if (document.querySelector('form[data-submitting="true"]')) return;
    if (!(await confirmAction({title: t('delete_job_title'), description: t('delete_job_desc'), name: jobName(job)}))) return;
    try { await api('/api/admin/jobs/' + encodeURIComponent(job.id), {method: 'DELETE'}); invalidateJobs(); closeModal(true); toast(t('deleted')); renderView(); }
    catch (error) { toast(errorMessage(error), true); }
  }
  function candidateEditor(profile = null) {
    const editing = Boolean(profile); const record = profile || {preferred_language: state.lang};
    const errors = formError(); const form = markDirty(el('form', {}, errors, el('p', {class: 'small-text muted'}, t('required_note'))));
    const core = el('div', {class: 'form-grid'},
      field(t('name'), 'name', record.name || '', {required: true, minlength: 2, maxlength: 120, autocomplete: 'name'}),
      field(t('email'), 'email', record.email || '', {type: 'email', required: !editing, disabled: editing, maxlength: 254, autocomplete: 'off', help: editing ? t('email_fixed') : ''}),
      field(t('phone'), 'phone', record.phone || '', {type: 'tel', maxlength: 50, autocomplete: 'tel'}),
      field(t('city'), 'city', record.city || '', {maxlength: 120, autocomplete: 'address-level2'}),
      field(t('headline'), 'headline', record.headline || '', {maxlength: 200, class: 'span-full'}),
      field(t('preferred_language'), 'preferred_language', record.preferred_language || 'ru', {choices: choices(['ru', 'en'])}));
    form.append(core);
    if (!editing) form.append(passwordField(t('initial_password'), 'password', {required: true, minlength: 12, autocomplete: 'new-password', help: t('password_help')}), el('p', {class: 'section-description'}, t('initial_password_help')));
    form.append(field(t('experience'), 'experience', record.experience || '', {textarea: true, maxlength: 10000, rows: 5}), field(t('skills'), 'skills', record.skills || '', {textarea: true, maxlength: 5000, rows: 3}));
    if (editing) {
      form.append(field(t('admin_notes'), 'admin_notes', record.admin_notes || '', {textarea: true, maxlength: 20000, help: t('notes_help'), rows: 4}), el('label', {class: 'checkbox-field'}, el('input', {type: 'checkbox', name: 'active', checked: record.active !== false}), el('span', {}, t('account_active'))), el('p', {class: 'section-description'}, t('inactive_help')));
    }
    const submit = button(t(editing ? 'save' : 'new_candidate'), null, '', null, {type: 'submit'});
    form.append(formActions(submit, editing ? button(t('delete'), () => deleteCandidate(record), 'danger-soft', 'delete') : null));
    form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, submit, errors, async () => {
      const body = Object.fromEntries(['name', 'phone', 'city', 'headline', 'experience', 'skills', 'preferred_language'].map(key => [key, value(form, key)]));
      if (editing) Object.assign(body, {admin_notes: value(form, 'admin_notes'), active: form.elements.namedItem('active').checked});
      else Object.assign(body, {email: value(form, 'email'), password: value(form, 'password')});
      await api('/api/admin/candidates' + (editing ? '/' + encodeURIComponent(record.id) : ''), {method: editing ? 'PATCH' : 'POST', body});
      form.dataset.dirty = 'false'; form.reset(); closeModal(true); toast(t(editing ? 'saved' : 'created')); renderView();
    }); });
    openModal(t(editing ? 'candidate_edit' : 'candidate_create'), form, {wide: true});
  }
  async function deleteCandidate(profile) {
    if (document.querySelector('form[data-submitting="true"]')) return;
    if (!(await confirmAction({title: t('delete_candidate_title'), description: t('delete_candidate_desc'), name: profile.name + ' · ' + profile.email}))) return;
    try { await api('/api/admin/candidates/' + encodeURIComponent(profile.id), {method: 'DELETE'}); closeModal(true); toast(t('deleted')); renderView(); }
    catch (error) { toast(errorMessage(error), true); }
  }
  function detailField(label, content, full = false) { return el('div', {class: 'detail-field' + (full ? ' full' : '')}, el('dt', {}, label), el('dd', {}, content || t('no_information'))); }
  function textSection(title, text, fallback = 'no_information') { return el('section', {class: 'detail-section'}, el('h3', {}, title), el('p', {class: 'preserve-lines'}, text || t(fallback))); }
  function attachmentCard(file) {
    const isPhoto = file.kind === 'photo';
    return el('div', {class: 'attachment'}, el('div', {class: 'attachment-info'}, icon(isPhoto ? 'photo' : 'document'), el('div', {}, el('strong', {}, file.filename), el('small', {}, t(isPhoto ? 'photo' : 'resume') + ' · ' + formatSize(file.size)))), link(t(isPhoto ? 'view_photo' : 'download'), fileUrl(file), 'secondary small', null, true));
  }
  function attachments(resume, photo) {
    const files = [resume, photo].filter(file => file?.id);
    return files.length ? el('div', {class: 'attachment-list'}, files.map(attachmentCard)) : el('p', {class: 'muted-panel'}, t('no_attachments'));
  }
  function contactContent(text, type) {
    if (!text) return t('no_information');
    if (type === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return el('a', {href: 'mailto:' + encodeURIComponent(text).replace('%40', '@')}, text);
    if (type === 'phone' && /^\+?[\d\s().-]+$/.test(text)) return el('a', {href: 'tel:' + text.replace(/[^+\d]/g, '')}, text);
    return text;
  }
  async function candidateDetail(id) {
    const token = openModal(t('candidate_details'), loading(), {wide: true});
    try {
      const profile = await api('/api/admin/candidates/' + encodeURIComponent(id)); if (token !== modalSequence || !modal.open) return;
      const heading = el('div', {class: 'profile-heading'}, avatar(profile.name, profile.photo, true), el('div', {}, el('h3', {}, profile.name), el('p', {}, profile.headline || profile.email), statusBadge(profile.active === false ? 'inactive' : 'active')));
      const details = el('dl', {class: 'detail-grid'}, detailField(t('email'), contactContent(profile.email, 'email')), detailField(t('phone'), contactContent(profile.phone, 'phone')), detailField(t('city'), profile.city), detailField(t('preferred_language'), t(profile.preferred_language || 'ru')), detailField(t('created_at'), date(profile.created_at, true)), detailField(t('updated'), date(profile.updated_at, true)));
      const content = el('div', {}, heading, details, el('h3', {}, t('attachments')), attachments(profile.resume, profile.photo), el('p', {class: 'small-text muted'}, t('private_files')), textSection(t('experience'), profile.experience), textSection(t('skills'), profile.skills));
      if (profile.admin_notes) content.append(textSection(t('admin_notes'), profile.admin_notes));
      const history = el('section', {class: 'detail-section'}, el('h3', {}, t('candidate_history')));
      if (profile.applications?.length) history.append(recordTable([t('job'), t('status'), t('applied_at')], profile.applications.map(record => el('tr', {}, primaryCell(t('job'), applicationJobName(record), record.job_city, () => applicationDetail(record.id)), listCell(t('status'), statusBadge(record.status)), listCell(t('applied_at'), date(record.created_at))))));
      else history.append(el('p', {class: 'muted-panel'}, t('candidate_no_apps')));
      content.append(history, el('div', {class: 'form-actions spread'}, button(t('delete'), () => deleteCandidate(profile), 'danger-soft', 'delete'), el('div', {class: 'row-actions'}, button(t('close'), () => closeModal(), 'secondary'), button(t('edit'), () => candidateEditor(profile), '', 'edit'))));
      openModal(t('candidate_details'), content, {wide: true});
    } catch (error) { if (token === modalSequence && modal.open) openModal(t('candidate_details'), el('div', {}, notice(errorMessage(error), 'error'), button(t('retry'), () => candidateDetail(id), 'secondary'))); }
  }

  async function applicationDetail(id) {
    const token = openModal(t('application_details'), loading(), {wide: true});
    try {
      const record = await api('/api/admin/applications/' + encodeURIComponent(id)); if (token !== modalSequence || !modal.open) return;
      const profile = record.candidate || {};
      const content = el('div', {}, el('div', {class: 'review-summary'}, el('h3', {}, applicationJobName(record)), el('p', {}, record.job_city || '—')),
        el('div', {class: 'profile-heading'}, avatar(profile.name || t('candidate'), record.photo, true), el('div', {}, el('h3', {}, profile.name || t('candidate')), el('p', {}, profile.headline || profile.email || ''), el('div', {class: 'row-actions'}, button(t('view_candidate'), async () => { if (await mayDiscardPage()) { const dirty = modal.querySelector('form'); if (dirty) dirty.dataset.dirty = 'false'; candidateDetail(record.candidate_id); } }, 'ghost small')))),
        el('div', {class: 'record-meta'}, el('span', {}, t('applied_at') + ': ' + date(record.created_at, true)), el('span', {}, t('updated') + ': ' + date(record.updated_at, true))),
        el('dl', {class: 'detail-grid'}, detailField(t('email'), contactContent(profile.email, 'email')), detailField(t('phone'), contactContent(profile.phone, 'phone'))),
        el('h3', {}, t('application_files')), attachments(record.resume, record.photo), el('p', {class: 'section-description'}, t('snapshot_note')), textSection(t('message'), record.message, 'no_message'), el('div', {class: 'divider'}));
      if (record.status === 'withdrawn') content.append(notice(t('withdrawn_note'), 'warning'));
      const errors = formError();
      const form = markDirty(el('form', {}, el('h3', {}, t('review')), el('p', {class: 'section-description'}, t('review_help')), errors,
        field(t('status'), 'status', record.status, {choices: choices(APPLICATION_STATUSES)}), field(t('admin_notes'), 'admin_notes', record.admin_notes || '', {textarea: true, rows: 5, maxlength: 20000, help: t('notes_help')})));
      const submit = button(t('save'), null, '', null, {type: 'submit'}); form.append(formActions(submit));
      form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, submit, errors, async () => {
        await api('/api/admin/applications/' + encodeURIComponent(record.id), {method: 'PATCH', body: {status: value(form, 'status'), admin_notes: value(form, 'admin_notes')}});
        form.dataset.dirty = 'false'; closeModal(true); toast(t('saved')); renderView();
      }); });
      content.append(form); openModal(t('application_details'), content, {wide: true});
    } catch (error) { if (token === modalSequence && modal.open) openModal(t('application_details'), el('div', {}, notice(errorMessage(error), 'error'), button(t('retry'), () => applicationDetail(id), 'secondary'))); }
  }
  function enquiryDetail(record) {
    const content = el('div', {}, el('div', {class: 'profile-heading'}, avatar(record.name), el('div', {}, el('h3', {}, record.name), el('p', {}, record.company || t(record.type)), statusBadge(record.status))),
      el('dl', {class: 'detail-grid'}, detailField(t('email'), contactContent(record.email, 'email')), detailField(t('phone'), contactContent(record.phone, 'phone')), detailField(t('type'), t(record.type)), detailField(t('city'), record.city), detailField(t('company'), record.company), detailField(t('role'), record.role), detailField(t('received_at'), date(record.created_at, true))),
      textSection(t('message'), record.message), el('div', {class: 'divider'}));
    const errors = formError(); const form = markDirty(el('form', {}, errors, field(t('status'), 'status', record.status, {choices: choices(ENQUIRY_STATUSES)}), field(t('admin_notes'), 'admin_notes', record.admin_notes || '', {textarea: true, maxlength: 20000, rows: 5, help: t('notes_help')})));
    const submit = button(t('save'), null, '', null, {type: 'submit'});
    form.append(formActions(submit, button(t('delete'), () => deleteEnquiry(record), 'danger-soft', 'delete')));
    form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, submit, errors, async () => {
      await api('/api/admin/enquiries/' + encodeURIComponent(record.id), {method: 'PATCH', body: {status: value(form, 'status'), admin_notes: value(form, 'admin_notes')}});
      form.dataset.dirty = 'false'; closeModal(true); toast(t('saved')); renderView();
    }); });
    content.append(form); openModal(t('enquiry_details'), content, {wide: true});
  }
  async function deleteEnquiry(record) {
    if (document.querySelector('form[data-submitting="true"]')) return;
    if (!(await confirmAction({title: t('delete_enquiry_title'), description: t('delete_enquiry_desc'), name: record.name + (record.company ? ' · ' + record.company : '')}))) return;
    try { await api('/api/admin/enquiries/' + encodeURIComponent(record.id), {method: 'DELETE'}); closeModal(true); toast(t('deleted')); renderView(); }
    catch (error) { toast(errorMessage(error), true); }
  }
  async function renderSettings(content, active) {
    const company = await api('/api/admin/settings'); if (!active()) return;
    const details = el('section', {class: 'card'}, el('h2', {}, t('company_settings')), el('p', {}, t('company_settings_desc')));
    const errors = formError();
    const form = markDirty(el('form', {}, errors, el('div', {class: 'form-grid'},
      field(t('company_name'), 'name', company.name || '', {required: true, minlength: 2, maxlength: 120, autocomplete: 'organization', class: 'span-full'}),
      field(t('city'), 'city', company.city || '', {maxlength: 120, autocomplete: 'address-level2'}),
      field(t('contact_phone'), 'contact_phone', company.contact_phone || '', {type: 'tel', maxlength: 50, autocomplete: 'tel'}),
      field(t('contact_email'), 'contact_email', company.contact_email || '', {type: 'email', maxlength: 254, autocomplete: 'email', class: 'span-full'}),
      field(t('website_url'), 'website_url', company.website_url || '', {type: 'url', maxlength: 500, placeholder: 'https://', help: t('website_help'), class: 'span-full'}),
      field(t('privacy_email'), 'privacy_email', company.privacy_email || '', {type: 'email', maxlength: 254, class: 'span-full'})), el('p', {class: 'section-description'}, t('optional_contacts'))));
    const submit = button(t('save'), null, '', null, {type: 'submit'}); form.append(el('div', {class: 'form-actions'}, submit));
    form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, submit, errors, async () => {
      const body = Object.fromEntries(['name', 'city', 'contact_email', 'contact_phone', 'website_url', 'privacy_email'].map(key => [key, value(form, key)]));
      if (body.website_url) { let url; try { url = new URL(body.website_url); } catch (_) { throw validation(t('error_invalid_url')); } if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw validation(t('error_invalid_url')); }
      const saved = await api('/api/admin/settings', {method: 'PATCH', body}); if (state.config) state.config.company = saved;
      form.dataset.dirty = 'false'; toast(t('saved'));
    }); });
    details.append(form);
    const security = el('section', {class: 'card'}, el('h2', {}, t('security')), el('p', {}, t('security_desc')));
    const passwordErrors = formError();
    const passwordForm = markDirty(el('form', {}, passwordErrors, el('input', {type: 'hidden', name: 'username', value: state.user.email, autocomplete: 'username'}),
      passwordField(t('current_password'), 'current_password', {required: true, autocomplete: 'current-password'}),
      passwordField(t('new_password'), 'new_password', {required: true, minlength: 12, autocomplete: 'new-password', help: t('password_help')}),
      passwordField(t('confirm_password'), 'password_confirm', {required: true, minlength: 12, autocomplete: 'new-password'})));
    const passwordSubmit = button(t('change_password'), null, 'secondary', 'lock', {type: 'submit'}); passwordForm.append(el('div', {class: 'form-actions'}, passwordSubmit));
    passwordForm.addEventListener('submit', event => { event.preventDefault(); submitForm(passwordForm, passwordSubmit, passwordErrors, async () => {
      if (value(passwordForm, 'new_password') !== value(passwordForm, 'password_confirm')) throw validation(t('password_mismatch'));
      try { await api('/api/auth/change-password', {method: 'POST', body: {current_password: value(passwordForm, 'current_password'), new_password: value(passwordForm, 'new_password')}}); }
      catch (error) { if (error.code === 'invalid_credentials') throw validation(t('error_password')); throw error; }
      passwordForm.reset(); passwordForm.dataset.dirty = 'false'; toast(t('password_changed'));
    }); });
    security.append(passwordForm); content.replaceChildren(el('div', {class: 'settings-grid'}, details, security));
  }

  async function bootstrap() {
    state.busy = true; document.documentElement.lang = state.lang;
    app.replaceChildren(el('main', {class: 'boot-state', id: 'main-content'}, el('span', {class: 'loader', 'aria-hidden': 'true'}), el('p', {role: 'status'}, t('loading'))));
    try {
      const [config, session] = await Promise.all([api('/api/config'), api('/api/auth/session')]);
      state.config = config; state.user = session.user; state.csrf = session.csrf_token; state.busy = false; render();
    } catch (error) {
      state.busy = false;
      app.replaceChildren(el('main', {class: 'card full-error', id: 'main-content'}, brand(), el('div', {class: 'divider'}), el('h1', {}, t('admin')), notice(errorMessage(error), 'error'), button(t('retry'), bootstrap), el('div', {class: 'inline-links'}, el('a', {href: '/' + state.lang + '/'}, t('public_site')))));
    }
  }
  bootstrap();

})();
