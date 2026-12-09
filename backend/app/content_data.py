"""Sample reviews, clients and team members, and the starter articles.

The samples are loaded only together with the other demo data
(SEED_DEMO_DATA=true), are marked `demo: True`, say plainly that they are
samples, and are removed by the "remove demo data" button in the admin panel.
A live site shows only what the team has entered itself: real reviews, real
clients, real people.

The three starter articles are real texts written for this site. On a live
site they are put into an empty news list once as hidden drafts, so nothing is
published in the company's name before someone has read it: the admin switches
each one on in Admin -> News. In the demo they are shown, tagged as demo.
"""

DEMO_REVIEWS = [
    {
        "author": "Имя клиента",
        "company": "Название компании",
        "role_ru": "Директор по персоналу",
        "role_en": "HR director",
        "text_ru": (
            "Это образец отзыва работодателя. Замените его словами настоящего клиента в панели управления: "
            "кого искали, как прошёл подбор и что получилось в итоге."
        ),
        "text_en": (
            "This is a sample employer review. Replace it in the admin panel with a real client's words: "
            "who they were looking for, how the selection went and what came of it."
        ),
        "rating": 5,
    },
    {
        "author": "Имя специалиста",
        "company": "",
        "role_ru": "Сварщик, трудоустроен в России",
        "role_en": "Welder, placed in Russia",
        "text_ru": (
            "Это образец отзыва специалиста. Здесь может быть рассказ о том, как проходили собеседование, "
            "оформление документов и первые недели на новом месте."
        ),
        "text_en": (
            "This is a sample review from a specialist. It could tell how the interview, the paperwork "
            "and the first weeks at the new workplace went."
        ),
        "rating": 5,
    },
]

DEMO_CLIENTS = [
    {"name": "Логотип клиента 1"},
    {"name": "Логотип клиента 2"},
    {"name": "Логотип клиента 3"},
    {"name": "Логотип клиента 4"},
]

DEMO_TEAM = [
    {"name": "Имя Фамилия", "role_ru": "Директор", "role_en": "Director"},
    {"name": "Имя Фамилия", "role_ru": "Менеджер по подбору персонала", "role_en": "Recruitment manager"},
    {"name": "Имя Фамилия", "role_ru": "Специалист по визам и документам", "role_en": "Visa and documents specialist"},
]

STARTER_ARTICLES = [
    {
        "slug": "hiring-from-india-employer-steps",
        "category": "employers",
        "title_ru": "Как нанять работника из Индии: шаги работодателя",
        "title_en": "Hiring a worker from India: the employer's steps",
        "summary_ru": "От заявки до первого рабочего дня: что делает работодатель и на каких этапах помогает агентство.",
        "summary_en": "From the request to the first working day: what the employer does and where the agency helps.",
        "body_ru": (
            "Найм специалиста из Индии состоит из понятных шагов. Чем раньше работодатель их планирует, "
            "тем спокойнее проходит весь процесс.\n\n"
            "## 1. Точная заявка\n\n"
            "Должность, опыт, условия работы, проживание и желаемая дата выхода. Чем точнее заявка, тем быстрее "
            "находятся подходящие кандидаты.\n\n"
            "## 2. Подбор и собеседования\n\n"
            "Агентство показывает анкеты кандидатов, которые подходят под согласованные требования, и организует "
            "онлайн-собеседования. Решение всегда остаётся за работодателем.\n\n"
            "## 3. Документы\n\n"
            "Для работника из визовой страны нужны разрешительные документы и рабочая виза. Состав документов "
            "и сроки зависят от действующих миграционных правил, поэтому их уточняют перед началом оформления.\n\n"
            "## 4. Приезд и первые дни\n\n"
            "- встреча специалиста;\n"
            "- постановка на учёт и оформление на месте;\n"
            "- знакомство с рабочим местом и правилами.\n\n"
            "Оставьте заявку на сайте, и мы расскажем, как эти шаги выглядят для вашей компании."
        ),
        "body_en": (
            "Hiring a specialist from India follows clear steps. The earlier an employer plans them, "
            "the calmer the whole process is.\n\n"
            "## 1. A precise request\n\n"
            "The position, experience, working conditions, accommodation and the start date you want. The more "
            "precise the request, the faster suitable candidates are found.\n\n"
            "## 2. Selection and interviews\n\n"
            "The agency shows profiles of candidates who match the agreed requirements and arranges online "
            "interviews. The decision always stays with the employer.\n\n"
            "## 3. Documents\n\n"
            "A worker from a visa country needs permit documents and a work visa. The exact set of documents "
            "and the timing depend on the migration rules in force, so they are confirmed before the paperwork starts.\n\n"
            "## 4. Arrival and the first days\n\n"
            "- meeting the specialist;\n"
            "- registration and paperwork on arrival;\n"
            "- an introduction to the workplace and its rules.\n\n"
            "Leave a request on the website and we will explain how these steps look for your company."
        ),
    },
    {
        "slug": "resume-for-a-job-in-russia",
        "category": "candidates",
        "title_ru": "Как подготовить резюме для работы в России",
        "title_en": "How to prepare your resume for a job in Russia",
        "summary_ru": "Пять простых правил, которые помогают работодателю быстро понять ваш опыт.",
        "summary_en": "Five simple rules that help an employer understand your experience quickly.",
        "body_ru": (
            "Работодатель читает резюме за пару минут. Помогите ему сразу увидеть главное.\n\n"
            "- Укажите профессию и стаж в годах в первой строке.\n"
            "- Перечислите оборудование, инструменты и виды работ, которые вы знаете.\n"
            "- Назовите компании и объекты, где вы работали, и годы работы.\n"
            "- Приложите сертификаты и проверьте срок действия паспорта.\n"
            "- Пишите только правду: опыт проверяют на собеседовании и пробной работе.\n\n"
            "Резюме можно загрузить в личном кабинете на сайте и там же скачать готовую анкету в PDF."
        ),
        "body_en": (
            "An employer reads a resume in a couple of minutes. Help them see the main points at once.\n\n"
            "- Put your trade and years of experience in the first line.\n"
            "- List the equipment, tools and types of work you know.\n"
            "- Name the companies and sites where you worked, with the years.\n"
            "- Attach your certificates and check that your passport is valid.\n"
            "- Write only what is true: experience is checked at the interview and in a trial task.\n\n"
            "You can upload your resume in your account on this website and download your finished profile as a PDF there."
        ),
    },
    {
        "slug": "product-catalogue-on-the-website",
        "category": "company",
        "title_ru": "На сайте появился каталог продукции",
        "title_en": "The product catalogue is now on the website",
        "summary_ru": "Овощи, фрукты, специи, рис, бобовые и медицинские расходные материалы: запрос можно отправить прямо со страницы.",
        "summary_en": "Vegetables, fruit, spices, rice, pulses and medical supplies: an enquiry can be sent straight from the page.",
        "body_ru": (
            "В разделе «Продукция» собраны товары, которые поставляет AKBER IMPEX. Они разделены по категориям, "
            "чтобы нужную позицию было легко найти.\n\n"
            "Выберите товар и отправьте запрос: укажите объём и удобный способ связи, и мы ответим с условиями поставки."
        ),
        "body_en": (
            "The Products section lists the goods AKBER IMPEX supplies. They are grouped by category, "
            "so the item you need is easy to find.\n\n"
            "Choose a product and send an enquiry: tell us the volume and how to reach you, and we will reply with the supply terms."
        ),
    },
]
