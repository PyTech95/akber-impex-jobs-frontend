"""Default site content and the demo data loaded into an empty database.

Everything here can be changed later from the admin panel. Demo vacancies and
candidate profiles are marked `demo: True`; the admin panel has a button that
removes them all before the site goes live.
"""

DEFAULT_SETTINGS = {
    "phone": "+7 962 309-98-61",
    # Who answers that number; shown next to it on the website.
    "phone_label_ru": "Менеджер по маркетингу",
    "phone_label_en": "Marketing manager",
    "email": "",
    "whatsapp": "",
    "telegram": "",
    "address_ru": "Москва, Россия",
    "address_en": "Moscow, Russia",
    # Search engines and visitor statistics (Admin -> SEO). Empty = switched off.
    # Google Search Console: the code from the "HTML tag" method. This one belongs to the
    # property https://akberimpex.ru added on 12 Dec 2026; the same property is also confirmed
    # by the file frontend/public/googlef824a011927ad187.html. Keep both in place.
    "seo_google_verification": "ueJX-eOQDPJOHqOmKnPyzNFlcujdeXhYL2bDTYgnJnM",
    "seo_yandex_verification": "",   # Yandex Webmaster: the code from the "Meta tag" method
    "seo_metrica_id": "",            # Yandex Metrica counter number
    "seo_ga4_id": "",                # Google Analytics 4 measurement ID (G-XXXXXXX)
    # Own title and description per page and language; empty = the built-in text (see seo.py).
    "seo_pages": {},
    # Home page blocks filled in from the admin panel. Empty = not shown.
    "figures": [],          # the company's own numbers, next to the live counters
    "ratings": [],          # ratings on review platforms (Yandex Maps, 2GIS, ...)
    "guarantees": [],       # what the company guarantees to employers
    "video_url": "",        # a RuTube, VK Video or YouTube link
    "video_title_ru": "",
    "video_title_en": "",
    "social_vk": "",
    "social_max": "",
    "social_dzen": "",
    "social_tenchat": "",
    "hours_ru": "Пн–Пт, 10:00–19:00 (МСК)",
    "hours_en": "Mon–Fri, 10:00–19:00 (Moscow time)",
    "about_ru": (
        "AKBER IMPEX — кадровое агентство в Москве. Мы подбираем персонал для российских "
        "компаний и сопровождаем специалистов из Индии на всех этапах трудоустройства в России: "
        "от первого собеседования до приезда и адаптации на рабочем месте.\n\n"
        "Для нас важны понятная коммуникация, прозрачные условия и внимание к деталям каждого "
        "обращения — и со стороны работодателя, и со стороны кандидата."
    ),
    "about_en": (
        "AKBER IMPEX is a recruitment agency based in Moscow. We source staff for Russian "
        "companies and support specialists from India at every stage of employment in Russia, "
        "from the first interview to arrival and settling in at the workplace.\n\n"
        "Clear communication, transparent terms and attention to the details of every request "
        "matter to us, on the employer's side and on the candidate's side alike."
    ),
    "hero_image_id": "",
    "visa_steps": [
        {
            "title_ru": "Заявка и проверка документов",
            "title_en": "Application and document check",
            "text_ru": "Кандидат отправляет резюме и копии документов. Мы проверяем опыт, квалификацию и срок действия загранпаспорта.",
            "text_en": "The candidate sends a resume and copies of documents. We check experience, qualifications and passport validity.",
        },
        {
            "title_ru": "Собеседование с работодателем",
            "title_en": "Interview with the employer",
            "text_ru": "Организуем онлайн-собеседование с российской компанией и, при необходимости, проверку профессиональных навыков.",
            "text_en": "We arrange an online interview with the Russian company and, where needed, a trade skills test.",
        },
        {
            "title_ru": "Предложение о работе и договор",
            "title_en": "Job offer and contract",
            "text_ru": "Работодатель направляет предложение с условиями: должность, зарплата, график, проживание. Стороны подписывают договор.",
            "text_en": "The employer sends an offer with the terms: position, salary, schedule and accommodation. Both sides sign the contract.",
        },
        {
            "title_ru": "Приглашение и разрешительные документы",
            "title_en": "Invitation and work authorisation",
            "text_ru": "Работодатель в России оформляет приглашение на въезд и разрешительные документы, необходимые для работы иностранного специалиста.",
            "text_en": "The employer in Russia arranges the entry invitation and the work authorisation documents required for a foreign specialist.",
        },
        {
            "title_ru": "Рабочая виза",
            "title_en": "Work visa",
            "text_ru": "Кандидат подаёт документы на рабочую визу в визовый центр или консульство России в Индии. Мы помогаем подготовить пакет документов и записаться на подачу.",
            "text_en": "The candidate applies for a work visa at a Russian visa centre or consulate in India. We help prepare the document set and book the appointment.",
        },
        {
            "title_ru": "Перелёт и встреча",
            "title_en": "Travel and arrival",
            "text_ru": "Согласуем дату вылета, помогаем с билетами, организуем встречу в аэропорту и заселение.",
            "text_en": "We agree the departure date, help with tickets, and arrange the airport pickup and accommodation check-in.",
        },
        {
            "title_ru": "Регистрация и выход на работу",
            "title_en": "Registration and first day at work",
            "text_ru": "После приезда помогаем с миграционным учётом и обязательными процедурами, остаёмся на связи в первые недели работы.",
            "text_en": "After arrival we help with migration registration and the mandatory procedures, and stay in touch during the first weeks at work.",
        },
    ],
    "faqs": [
        {
            "q_ru": "Как откликнуться на вакансию?",
            "q_en": "How do I apply for a vacancy?",
            "a_ru": "Откройте вакансию, заполните короткую форму и приложите резюме. Если у вас есть личный кабинет, отклик отправляется в один клик, а статус виден в кабинете.",
            "a_en": "Open the vacancy, fill in the short form and attach your resume. With a personal account you apply in one click and can follow the status there.",
        },
        {
            "q_ru": "Кто увидит моё резюме и контакты?",
            "q_en": "Who will see my resume and contact details?",
            "a_ru": "Резюме и контактные данные видит только команда AKBER IMPEX. Если профиль публикуется на сайте, он показывается без контактов.",
            "a_en": "Only the AKBER IMPEX team sees your resume and contact details. If a profile is published on the website, it is shown without contacts.",
        },
        {
            "q_ru": "Гарантирует ли отклик трудоустройство?",
            "q_en": "Does applying guarantee a job?",
            "a_ru": "Нет. Отклик — это начало диалога: мы рассматриваем каждое обращение и связываемся, когда есть подходящая вакансия.",
            "a_en": "No. An application starts the conversation: we review every request and get in touch when there is a suitable vacancy.",
        },
        {
            "q_ru": "Сколько времени занимает оформление визы?",
            "q_en": "How long does the visa process take?",
            "a_ru": "Сроки зависят от работодателя, комплекта документов и загруженности консульства. Ориентировочные сроки мы сообщаем отдельно по каждой вакансии.",
            "a_en": "Timing depends on the employer, the document set and the consulate's workload. We give an estimate separately for each vacancy.",
        },
        {
            "q_ru": "Что нужно для заявки на подбор персонала?",
            "q_en": "What do you need for a staffing request?",
            "a_ru": "Название компании, должность, количество сотрудников, условия работы и контакт для связи. Остальное уточним при первом разговоре.",
            "a_en": "The company name, the position, the number of people, the working conditions and a contact person. We clarify the rest in the first conversation.",
        },
        {
            "q_ru": "Можно ли запросить конкретного кандидата с сайта?",
            "q_en": "Can I request a specific candidate from the website?",
            "a_ru": "Да. На странице профиля нажмите «Запросить кандидата»: мы получим номер профиля и свяжемся с вами.",
            "a_en": "Yes. Press “Request this candidate” on the profile page: we receive the profile ID and contact you.",
        },
    ],
}

DEMO_DEPARTMENTS = [
    {
        "key": "construction", "icon": "construction",
        "name_ru": "Строительство", "name_en": "Construction",
        "description_ru": "Каменщики, бетонщики, сварщики, электромонтажники, отделочники.",
        "description_en": "Masons, concrete workers, welders, electricians, finishers.",
    },
    {
        "key": "manufacturing", "icon": "factory",
        "name_ru": "Производство", "name_en": "Manufacturing",
        "description_ru": "Операторы станков, слесари, сборщики, упаковщики.",
        "description_en": "Machine operators, fitters, assemblers, packers.",
    },
    {
        "key": "warehouse", "icon": "warehouse",
        "name_ru": "Склад и логистика", "name_en": "Warehouse & Logistics",
        "description_ru": "Комплектовщики, грузчики, водители погрузчика, кладовщики.",
        "description_en": "Order pickers, loaders, forklift operators, storekeepers.",
    },
    {
        "key": "hospitality", "icon": "hospitality",
        "name_ru": "Гостиницы и рестораны", "name_en": "Hotels & Restaurants",
        "description_ru": "Повара, помощники повара, горничные, официанты.",
        "description_en": "Cooks, kitchen assistants, housekeepers, waiters.",
    },
    {
        "key": "manpower", "icon": "manpower",
        "name_ru": "Рабочий персонал", "name_en": "Manpower",
        "description_ru": "Разнорабочие и линейный персонал для любых задач.",
        "description_en": "Helpers and general staff for any task.",
    },
    {
        "key": "digital", "icon": "digital",
        "name_ru": "Digital и IT", "name_en": "Digital & IT",
        "description_ru": "Digital-менеджеры, SMM-специалисты, разработчики, техподдержка.",
        "description_en": "Digital managers, SMM specialists, developers, tech support.",
    },
    {
        "key": "agriculture", "icon": "agriculture",
        "name_ru": "Сельское хозяйство", "name_en": "Agriculture",
        "description_ru": "Рабочие теплиц, сборщики урожая, животноводы.",
        "description_en": "Greenhouse workers, harvesters, livestock workers.",
    },
]

_BENEFITS_RU = "Официальное трудоустройство\nПроживание предоставляется работодателем\nПомощь с приглашением и рабочей визой\nВстреча в аэропорту и сопровождение"
_BENEFITS_EN = "Official employment contract\nAccommodation provided by the employer\nHelp with the invitation and work visa\nAirport pickup and on-site support"

DEMO_JOBS = [
    {
        "dept": "construction", "featured": True,
        "title_ru": "Сварщик на полуавтомат", "title_en": "MIG/MAG Welder",
        "city_ru": "Москва", "city_en": "Moscow",
        "salary_min": 110000, "salary_max": 140000, "employment": "rotation", "vacancies": 12,
        "description_ru": "Сварка металлоконструкций на строительных объектах и в цеху. Работа по чертежам в составе бригады.",
        "description_en": "Welding steel structures on construction sites and in the workshop. Working from drawings as part of a crew.",
        "requirements_ru": "Опыт работы сварщиком от 3 лет\nУмение читать чертежи\nДействующий загранпаспорт",
        "requirements_en": "3+ years of welding experience\nAbility to read drawings\nValid international passport",
    },
    {
        "dept": "warehouse", "featured": True,
        "title_ru": "Комплектовщик на склад", "title_en": "Warehouse Order Picker",
        "city_ru": "Московская область", "city_en": "Moscow Region",
        "salary_min": 85000, "salary_max": 105000, "employment": "rotation", "vacancies": 30,
        "description_ru": "Сборка заказов по терминалу сбора данных, упаковка и маркировка товара на современном складе.",
        "description_en": "Picking orders with a handheld scanner, packing and labelling goods in a modern warehouse.",
        "requirements_ru": "Опыт работы на складе приветствуется\nВнимательность и физическая выносливость\nБазовый английский язык",
        "requirements_en": "Warehouse experience is welcome\nAttention to detail and physical stamina\nBasic English",
    },
    {
        "dept": "construction", "featured": False,
        "title_ru": "Бетонщик", "title_en": "Concrete Worker",
        "city_ru": "Санкт-Петербург", "city_en": "Saint Petersburg",
        "salary_min": 95000, "salary_max": 120000, "employment": "rotation", "vacancies": 20,
        "description_ru": "Устройство опалубки, армирование и бетонирование на объектах жилищного строительства.",
        "description_en": "Formwork, reinforcement and concreting on residential construction sites.",
        "requirements_ru": "Опыт на монолитных работах от 2 лет\nГотовность работать на высоте\nДействующий загранпаспорт",
        "requirements_en": "2+ years in cast-in-place concrete works\nReady to work at height\nValid international passport",
    },
    {
        "dept": "hospitality", "featured": True,
        "title_ru": "Повар горячего цеха", "title_en": "Hot Kitchen Cook",
        "city_ru": "Казань", "city_en": "Kazan",
        "salary_min": 80000, "salary_max": 100000, "employment": "full_time", "vacancies": 6,
        "description_ru": "Приготовление блюд индийской и европейской кухни в ресторане при гостинице.",
        "description_en": "Preparing Indian and European dishes in a hotel restaurant.",
        "requirements_ru": "Опыт работы поваром от 3 лет\nЗнание санитарных норм\nАнглийский язык на разговорном уровне",
        "requirements_en": "3+ years as a cook\nKnowledge of hygiene standards\nConversational English",
    },
    {
        "dept": "manufacturing", "featured": False,
        "title_ru": "Оператор станков с ЧПУ", "title_en": "CNC Machine Operator",
        "city_ru": "Екатеринбург", "city_en": "Yekaterinburg",
        "salary_min": 105000, "salary_max": 130000, "employment": "full_time", "vacancies": 8,
        "description_ru": "Работа на токарных и фрезерных станках с ЧПУ, контроль размеров деталей.",
        "description_en": "Operating CNC lathes and milling machines, checking part dimensions.",
        "requirements_ru": "Опыт работы на станках с ЧПУ от 3 лет\nЧтение чертежей, работа с измерительным инструментом\nТехническое образование",
        "requirements_en": "3+ years on CNC machines\nReading drawings, using measuring tools\nTechnical education",
    },
    {
        "dept": "digital", "featured": True,
        "title_ru": "Digital-менеджер", "title_en": "Digital Manager",
        "city_ru": "Москва", "city_en": "Moscow",
        "salary_min": 120000, "salary_max": 160000, "employment": "full_time", "vacancies": 2,
        "description_ru": "Ведение рекламных кампаний и социальных сетей для международных проектов компании.",
        "description_en": "Running advertising campaigns and social media for the company's international projects.",
        "requirements_ru": "Опыт в digital-маркетинге от 3 лет\nАнглийский язык — свободно\nПортфолио проектов",
        "requirements_en": "3+ years in digital marketing\nFluent English\nPortfolio of projects",
    },
    {
        "dept": "agriculture", "featured": False,
        "title_ru": "Рабочий тепличного комплекса", "title_en": "Greenhouse Worker",
        "city_ru": "Краснодар", "city_en": "Krasnodar",
        "salary_min": 70000, "salary_max": 90000, "employment": "rotation", "vacancies": 25,
        "description_ru": "Уход за растениями, сбор и сортировка урожая в современном тепличном комплексе.",
        "description_en": "Plant care, harvesting and sorting in a modern greenhouse complex.",
        "requirements_ru": "Опыт в сельском хозяйстве приветствуется\nАккуратность и выносливость\nДействующий загранпаспорт",
        "requirements_en": "Farming experience is welcome\nCare and stamina\nValid international passport",
    },
    {
        "dept": "manpower", "featured": False,
        "title_ru": "Разнорабочий на производство", "title_en": "General Production Helper",
        "city_ru": "Нижний Новгород", "city_en": "Nizhny Novgorod",
        "salary_min": 70000, "salary_max": 85000, "employment": "rotation", "vacancies": 40,
        "description_ru": "Подсобные работы на производственной линии: подача материалов, упаковка, уборка рабочей зоны.",
        "description_en": "Support work on a production line: feeding materials, packing, keeping the work area clean.",
        "requirements_ru": "Опыт не обязателен\nФизическая выносливость\nДействующий загранпаспорт",
        "requirements_en": "No experience required\nPhysical stamina\nValid international passport",
    },
]

DEMO_CANDIDATES = [
    {
        "dept": "construction", "site_section": "profiles", "featured": True, "status": "shortlisted",
        "full_name": "Arjun Mehta", "email": "arjun.mehta@example.com", "city": "Pune", "experience_years": 7,
        "position_ru": "Сварщик (MIG/MAG, TIG)", "position_en": "Welder (MIG/MAG, TIG)",
        "skills": ["MIG/MAG", "TIG", "Pipe welding", "Reading drawings"],
        "languages": ["Hindi", "English"], "education": "ITI, Welder trade",
        "summary_ru": "Сварщик с опытом на металлоконструкциях и трубопроводах. Работал в бригадах на крупных строительных объектах.",
        "summary_en": "Welder experienced in steel structures and pipelines. Has worked in crews on large construction sites.",
    },
    {
        "dept": "construction", "site_section": "profiles", "featured": True, "status": "screening",
        "full_name": "Imran Shaikh", "email": "imran.shaikh@example.com", "city": "Mumbai", "experience_years": 6,
        "position_ru": "Электромонтажник", "position_en": "Industrial Electrician",
        "skills": ["Cable laying", "Panel assembly", "Lighting systems", "Safety rules"],
        "languages": ["Hindi", "English", "Marathi"], "education": "Diploma in Electrical Engineering",
        "summary_ru": "Монтаж силовых и осветительных сетей на промышленных и жилых объектах, сборка электрощитов.",
        "summary_en": "Installs power and lighting networks on industrial and residential sites, assembles electrical panels.",
    },
    {
        "dept": "warehouse", "site_section": "profiles", "featured": False, "status": "new",
        "full_name": "Deepak Sharma", "email": "deepak.sharma@example.com", "city": "Jaipur", "experience_years": 5,
        "position_ru": "Водитель погрузчика", "position_en": "Forklift Operator",
        "skills": ["Reach truck", "Counterbalance forklift", "WMS scanner", "Loading and unloading"],
        "languages": ["Hindi", "English"], "education": "Higher secondary, forklift licence",
        "summary_ru": "Работа на ричтраке и вилочном погрузчике на складах класса А, опыт с системами складского учёта.",
        "summary_en": "Operates reach trucks and forklifts in class A warehouses, experienced with warehouse management systems.",
    },
    {
        "dept": "hospitality", "site_section": "profiles", "featured": True, "status": "interview",
        "full_name": "Anil Thapa", "email": "anil.thapa@example.com", "city": "Delhi", "experience_years": 8,
        "position_ru": "Повар", "position_en": "Cook",
        "skills": ["Indian cuisine", "Continental cuisine", "Tandoor", "HACCP"],
        "languages": ["Hindi", "English", "Nepali"], "education": "Diploma in Hotel Management",
        "summary_ru": "Повар с опытом в гостиничных ресторанах: индийская и европейская кухня, работа на тандыре.",
        "summary_en": "Cook with hotel restaurant experience: Indian and continental cuisine, tandoor.",
    },
    {
        "dept": "digital", "site_section": "profiles", "featured": True, "status": "shortlisted",
        "full_name": "Priya Nair", "email": "priya.nair@example.com", "city": "Kochi", "experience_years": 5,
        "position_ru": "Digital-менеджер", "position_en": "Digital Marketing Manager",
        "skills": ["SEO", "Google Ads", "Social media", "Analytics"],
        "languages": ["English", "Hindi", "Malayalam"], "education": "MBA, Marketing",
        "summary_ru": "Ведёт рекламные кампании и социальные сети для международных брендов, работает с аналитикой.",
        "summary_en": "Runs advertising campaigns and social media for international brands, works with analytics.",
    },
    {
        "dept": "manufacturing", "site_section": "profiles", "featured": False, "status": "new",
        "full_name": "Manoj Singh", "email": "manoj.singh@example.com", "city": "Ludhiana", "experience_years": 6,
        "position_ru": "Оператор станков с ЧПУ", "position_en": "CNC Machine Operator",
        "skills": ["CNC lathe", "CNC milling", "Fanuc", "Measuring tools"],
        "languages": ["Hindi", "Punjabi", "English"], "education": "ITI, Machinist trade",
        "summary_ru": "Оператор токарных и фрезерных станков с ЧПУ, самостоятельно выполняет наладку и контроль деталей.",
        "summary_en": "Operates CNC lathes and milling machines, does his own set-up and part inspection.",
    },
    {
        "dept": "construction", "site_section": "profiles", "featured": False, "status": "screening",
        "full_name": "Suresh Yadav", "email": "suresh.yadav@example.com", "city": "Lucknow", "experience_years": 9,
        "position_ru": "Каменщик", "position_en": "Mason",
        "skills": ["Brickwork", "Block laying", "Plastering", "Reading drawings"],
        "languages": ["Hindi"], "education": "Secondary school",
        "summary_ru": "Кладка кирпича и блоков на жилых и коммерческих объектах, опыт работы за рубежом.",
        "summary_en": "Brick and block laying on residential and commercial sites, with experience of working abroad.",
    },
    {
        "dept": "agriculture", "site_section": "profiles", "featured": False, "status": "new",
        "full_name": "Kiran Reddy", "email": "kiran.reddy@example.com", "city": "Hyderabad", "experience_years": 4,
        "position_ru": "Рабочий теплицы", "position_en": "Greenhouse Worker",
        "skills": ["Plant care", "Harvesting", "Sorting and packing"],
        "languages": ["Telugu", "Hindi", "English"], "education": "Secondary school",
        "summary_ru": "Уход за овощными культурами в теплицах, сбор и сортировка урожая.",
        "summary_en": "Cares for vegetable crops in greenhouses, harvests and sorts produce.",
    },
    {
        "dept": "construction", "site_section": "placed", "featured": False, "status": "placed",
        "full_name": "Rakesh Verma", "email": "rakesh.verma@example.com", "city": "Bhopal", "experience_years": 8,
        "position_ru": "Сварщик", "position_en": "Welder",
        "skills": ["MIG/MAG", "Steel structures"], "languages": ["Hindi", "English"],
        "placed_city_ru": "Москва", "placed_city_en": "Moscow", "placed_date": "2026-09",
        "summary_ru": "", "summary_en": "", "education": "",
    },
    {
        "dept": "warehouse", "site_section": "placed", "featured": False, "status": "placed",
        "full_name": "Sanjay Patel", "email": "sanjay.patel@example.com", "city": "Surat", "experience_years": 4,
        "position_ru": "Водитель погрузчика", "position_en": "Forklift Operator",
        "skills": ["Reach truck", "WMS scanner"], "languages": ["Gujarati", "Hindi", "English"],
        "placed_city_ru": "Подольск", "placed_city_en": "Podolsk", "placed_date": "2026-10",
        "summary_ru": "", "summary_en": "", "education": "",
    },
    {
        "dept": "hospitality", "site_section": "placed", "featured": False, "status": "placed",
        "full_name": "Vikram Rao", "email": "vikram.rao@example.com", "city": "Bengaluru", "experience_years": 6,
        "position_ru": "Повар", "position_en": "Cook",
        "skills": ["Indian cuisine", "Banquets"], "languages": ["Kannada", "Hindi", "English"],
        "placed_city_ru": "Казань", "placed_city_en": "Kazan", "placed_date": "2026-10",
        "summary_ru": "", "summary_en": "", "education": "",
    },
    {
        "dept": "construction", "site_section": "placed", "featured": False, "status": "placed",
        "full_name": "Farhan Ali", "email": "farhan.ali@example.com", "city": "Kolkata", "experience_years": 7,
        "position_ru": "Электромонтажник", "position_en": "Electrician",
        "skills": ["Cable laying", "Panel assembly"], "languages": ["Bengali", "Hindi", "English"],
        "placed_city_ru": "Санкт-Петербург", "placed_city_en": "Saint Petersburg", "placed_date": "2026-11",
        "summary_ru": "", "summary_en": "", "education": "",
    },
]
