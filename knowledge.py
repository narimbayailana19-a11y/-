"""
Общая база знаний Аида: каждая запись — одно и то же знание сразу на трёх языках.
Из неё строятся вопросы на любом языке, ответы на любом языке («расскажи по-английски»)
и перевод только что сказанного ответа. Так знание не привязано к одному языку.

Запись: (вид, (рус. им. падеж, рус. «про кого/что»), каз. имя, англ. имя, описание ru, kk, en)
вид: "who" — человек, "what" — место или понятие.
"""
import random

KB = [
    ("who", ("Абай", "Абая"), "Абай", "Abai",
     "Абай Кунанбаев - великий казахский поэт и мыслитель. Он основал казахскую письменную литературу и написал Слова назидания.",
     "Абай Құнанбаев - ұлы қазақ ақыны және ойшылы. Ол қазақ жазба әдебиетінің негізін қалап, Қара сөздерді жазған.",
     "Abai Kunanbayev was a great Kazakh poet and thinker. He founded Kazakh written literature and wrote the Book of Words."),
    ("who", ("Пушкин", "Пушкина"), "Пушкин", "Pushkin",
     "Александр Пушкин - великий русский поэт. Он написал Евгения Онегина.",
     "Александр Пушкин - ұлы орыс ақыны. Ол Евгений Онегинді жазған.",
     "Alexander Pushkin was a great Russian poet. He wrote Eugene Onegin."),
    ("who", ("Толстой", "Толстого"), "Толстой", "Tolstoy",
     "Лев Толстой - великий русский писатель. Он написал Войну и мир и Анну Каренину.",
     "Лев Толстой - ұлы орыс жазушысы. Ол Соғыс және бейбітшілік пен Анна Каренинаны жазған.",
     "Leo Tolstoy was a great Russian writer. He wrote War and Peace and Anna Karenina."),
    ("who", ("Достоевский", "Достоевского"), "Достоевский", "Dostoevsky",
     "Фёдор Достоевский - русский писатель. Он написал Преступление и наказание.",
     "Фёдор Достоевский - орыс жазушысы. Ол Қылмыс пен жазаны жазған.",
     "Fyodor Dostoevsky was a Russian writer. He wrote Crime and Punishment."),
    ("who", ("Чехов", "Чехова"), "Чехов", "Chekhov",
     "Антон Чехов - русский писатель. Он писал короткие рассказы и пьесы.",
     "Антон Чехов - орыс жазушысы. Ол қысқа әңгімелер мен пьесалар жазған.",
     "Anton Chekhov was a Russian writer. He wrote short stories and plays."),
    ("who", ("Шекспир", "Шекспира"), "Шекспир", "Shakespeare",
     "Уильям Шекспир - английский драматург. Он написал Гамлета и Ромео и Джульетту.",
     "Уильям Шекспир - ағылшын драматургі. Ол Гамлет пен Ромео мен Джульеттаны жазған.",
     "William Shakespeare was an English playwright. He wrote Hamlet and Romeo and Juliet."),
    ("who", ("Мухтар Ауэзов", "Мухтара Ауэзова"), "Мұхтар Әуезов", "Mukhtar Auezov",
     "Мухтар Ауэзов - казахский писатель. Он написал роман Путь Абая.",
     "Мұхтар Әуезов - қазақ жазушысы. Ол Абай жолы романын жазған.",
     "Mukhtar Auezov was a Kazakh writer. He wrote the novel The Path of Abai."),
    ("who", ("Аль-Фараби", "Аль-Фараби"), "Әл-Фараби", "Al-Farabi",
     "Аль-Фараби - великий философ и учёный. Он родился в Отраре, его называют Вторым учителем.",
     "Әл-Фараби - ұлы философ және ғалым. Ол Отырарда туған, оны Екінші ұстаз деп атайды.",
     "Al-Farabi was a great philosopher and scientist. He was born in Otrar and is called the Second Teacher."),
    ("who", ("Чокан Валиханов", "Чокана Валиханова"), "Шоқан Уәлиханов", "Shokan Valikhanov",
     "Чокан Валиханов - казахский учёный и путешественник. Он изучал историю и обычаи народов Азии.",
     "Шоқан Уәлиханов - қазақ ғалымы және саяхатшысы. Ол Азия халықтарының тарихы мен салтын зерттеген.",
     "Shokan Valikhanov was a Kazakh scholar and traveler. He studied the history and customs of the peoples of Asia."),
    ("who", ("Жамбыл", "Жамбыла"), "Жамбыл", "Zhambyl",
     "Жамбыл Жабаев - знаменитый казахский акын. Он сочинял песни и стихи под домбру.",
     "Жамбыл Жабаев - атақты қазақ ақыны. Ол домбырамен өлең мен жыр шығарған.",
     "Zhambyl Zhabayev was a famous Kazakh folk poet. He composed songs and poems with the dombra."),
    ("who", ("Курмангазы", "Курмангазы"), "Құрманғазы", "Kurmangazy",
     "Курмангазы - великий казахский композитор. Он сочинял кюи для домбры, например Адай.",
     "Құрманғазы - ұлы қазақ композиторы. Ол домбыраға арналған күйлер шығарған, мысалы Адай.",
     "Kurmangazy was a great Kazakh composer. He wrote kuis for the dombra, such as Adai."),
    ("who", ("Абылай хан", "Абылай хана"), "Абылай хан", "Ablai Khan",
     "Абылай хан - казахский хан восемнадцатого века. Он объединил казахов и защищал их земли.",
     "Абылай хан - он сегізінші ғасырдағы қазақ ханы. Ол қазақтарды біріктіріп, жерін қорғаған.",
     "Ablai Khan was a Kazakh khan of the eighteenth century. He united the Kazakhs and defended their lands."),
    ("who", ("Ыбырай Алтынсарин", "Ыбырая Алтынсарина"), "Ыбырай Алтынсарин", "Ibrai Altynsarin",
     "Ыбырай Алтынсарин - казахский просветитель и учитель. Он открывал школы для казахских детей.",
     "Ыбырай Алтынсарин - қазақ ағартушысы және ұстазы. Ол қазақ балаларына мектептер ашқан.",
     "Ibrai Altynsarin was a Kazakh educator and teacher. He opened schools for Kazakh children."),
    ("who", ("Тохтар Аубакиров", "Тохтара Аубакирова"), "Тоқтар Әубәкіров", "Tokhtar Aubakirov",
     "Тохтар Аубакиров - первый казах в космосе. Он полетел в космос в 1991 году.",
     "Тоқтар Әубәкіров - ғарышқа ұшқан алғашқы қазақ. Ол 1991 жылы ғарышқа ұшқан.",
     "Tokhtar Aubakirov was the first Kazakh in space. He flew to space in 1991."),
    ("who", ("Гагарин", "Гагарина"), "Гагарин", "Gagarin",
     "Юрий Гагарин - первый человек в космосе. Он полетел в 1961 году с Байконура.",
     "Юрий Гагарин - ғарышқа ұшқан алғашқы адам. Ол 1961 жылы Байқоңырдан ұшқан.",
     "Yuri Gagarin was the first person in space. He flew in 1961 from Baikonur."),
    ("who", ("Ньютон", "Ньютона"), "Ньютон", "Newton",
     "Исаак Ньютон - английский учёный. Он открыл закон всемирного тяготения.",
     "Исаак Ньютон - ағылшын ғалымы. Ол бүкіләлемдік тартылыс заңын ашқан.",
     "Isaac Newton was an English scientist. He discovered the law of universal gravitation."),
    ("who", ("Эйнштейн", "Эйнштейна"), "Эйнштейн", "Einstein",
     "Альберт Эйнштейн - знаменитый физик. Он создал теорию относительности.",
     "Альберт Эйнштейн - атақты физик. Ол салыстырмалық теориясын жасаған.",
     "Albert Einstein was a famous physicist. He created the theory of relativity."),
    ("who", ("Менделеев", "Менделеева"), "Менделеев", "Mendeleev",
     "Дмитрий Менделеев - русский химик. Он создал периодическую таблицу элементов.",
     "Дмитрий Менделеев - орыс химигі. Ол химиялық элементтердің периодтық кестесін жасаған.",
     "Dmitri Mendeleev was a Russian chemist. He created the periodic table of elements."),
    ("who", ("Дарвин", "Дарвина"), "Дарвин", "Darwin",
     "Чарльз Дарвин - английский учёный. Он объяснил, как живые существа меняются со временем.",
     "Чарльз Дарвин - ағылшын ғалымы. Ол тіршілік иелерінің уақыт өте келе қалай өзгеретінін түсіндірген.",
     "Charles Darwin was an English scientist. He explained how living things change over time."),
    ("who", ("Моцарт", "Моцарта"), "Моцарт", "Mozart",
     "Вольфганг Моцарт - великий австрийский композитор. Он начал писать музыку в детстве.",
     "Вольфганг Моцарт - ұлы австриялық композитор. Ол музыканы бала кезінен жаза бастаған.",
     "Wolfgang Mozart was a great Austrian composer. He started writing music as a child."),
    ("who", ("Леонардо да Винчи", "Леонардо да Винчи"), "Леонардо да Винчи", "Leonardo da Vinci",
     "Леонардо да Винчи - итальянский художник и изобретатель. Он написал Мону Лизу.",
     "Леонардо да Винчи - итальяндық суретші және өнертапқыш. Ол Мона Лизаны салған.",
     "Leonardo da Vinci was an Italian artist and inventor. He painted the Mona Lisa."),
    ("who", ("Колумб", "Колумба"), "Колумб", "Columbus",
     "Христофор Колумб - мореплаватель. В 1492 году он доплыл до Америки.",
     "Христофор Колумб - теңізші. Ол 1492 жылы Америкаға жүзіп жеткен.",
     "Christopher Columbus was a sailor. In 1492 he sailed to America."),
    ("who", ("Чингисхан", "Чингисхана"), "Шыңғыс хан", "Genghis Khan",
     "Чингисхан - основатель Монгольской империи. Его империя была одной из самых больших в истории.",
     "Шыңғыс хан - Моңғол империясының негізін қалаушы. Оның империясы тарихтағы ең үлкен империялардың бірі болған.",
     "Genghis Khan was the founder of the Mongol Empire. His empire was one of the largest in history."),
    ("who", ("Наполеон", "Наполеона"), "Наполеон", "Napoleon",
     "Наполеон Бонапарт - французский император и полководец.",
     "Наполеон Бонапарт - француз императоры және қолбасшысы.",
     "Napoleon Bonaparte was a French emperor and military leader."),
    ("what", ("Алматы", "Алматы"), "Алматы", "Almaty",
     "Алматы - самый большой город Казахстана. Он стоит у подножия гор, раньше он был столицей.",
     "Алматы - Қазақстанның ең үлкен қаласы. Ол таудың етегінде орналасқан, бұрын астана болған.",
     "Almaty is the largest city in Kazakhstan. It lies at the foot of the mountains and used to be the capital."),
    ("what", ("Астана", "Астану"), "Астана", "Astana",
     "Астана - столица Казахстана. Она стала столицей в 1997 году.",
     "Астана - Қазақстанның астанасы. Ол 1997 жылы астана болды.",
     "Astana is the capital of Kazakhstan. It became the capital in 1997."),
    ("what", ("Казахстан", "Казахстан"), "Қазақстан", "Kazakhstan",
     "Казахстан - большая страна в центре Евразии. Это девятая по площади страна мира, столица - Астана.",
     "Қазақстан - Еуразияның ортасындағы үлкен ел. Ол аумағы бойынша әлемде тоғызыншы, астанасы - Астана.",
     "Kazakhstan is a big country in the center of Eurasia. It is the ninth largest country in the world, and its capital is Astana."),
    ("what", ("Байконур", "Байконур"), "Байқоңыр", "Baikonur",
     "Байконур - космодром в Казахстане. Отсюда в космос полетел Гагарин.",
     "Байқоңыр - Қазақстандағы ғарыш айлағы. Гагарин ғарышқа осы жерден ұшқан.",
     "Baikonur is a spaceport in Kazakhstan. Gagarin flew to space from here."),
    ("what", ("Каспийское море", "Каспийское море"), "Каспий теңізі", "the Caspian Sea",
     "Каспийское море - самое большое озеро на Земле. Оно омывает запад Казахстана.",
     "Каспий теңізі - Жердегі ең үлкен көл. Ол Қазақстанның батысында орналасқан.",
     "The Caspian Sea is the largest lake on Earth. It is in the west of Kazakhstan."),
    ("what", ("Балхаш", "Балхаш"), "Балқаш", "Lake Balkhash",
     "Балхаш - большое озеро в Казахстане. В одной его части вода пресная, а в другой солёная.",
     "Балқаш - Қазақстандағы үлкен көл. Оның бір бөлігінде су тұщы, ал екінші бөлігінде тұзды.",
     "Lake Balkhash is a big lake in Kazakhstan. One part of it has fresh water and the other part has salty water."),
    ("what", ("домбра", "домбру"), "домбыра", "the dombra",
     "Домбра - казахский музыкальный инструмент с двумя струнами.",
     "Домбыра - екі ішекті қазақтың ұлттық музыкалық аспабы.",
     "The dombra is a Kazakh musical instrument with two strings."),
    ("what", ("Наурыз", "Наурыз"), "Наурыз", "Nauryz",
     "Наурыз - праздник весны и нового года. Его отмечают 22 марта.",
     "Наурыз - көктем мен жаңа жылдың мерекесі. Оны 22 наурызда тойлайды.",
     "Nauryz is the holiday of spring and the new year. It is celebrated on March 22."),
    ("what", ("юрта", "юрту"), "киіз үй", "a yurt",
     "Юрта - традиционный дом кочевников. Её легко собрать и перевезти.",
     "Киіз үй - көшпелілердің дәстүрлі баспанасы. Оны оңай құрастырып, көшіруге болады.",
     "A yurt is the traditional home of nomads. It is easy to put up and move."),
    ("what", ("бешбармак", "бешбармак"), "бешбармақ", "beshbarmak",
     "Бешбармак - казахское национальное блюдо из мяса и теста.",
     "Бешбармақ - еттен және қамырдан жасалатын қазақтың ұлттық тағамы.",
     "Beshbarmak is a Kazakh national dish made of meat and dough."),
    ("what", ("кумыс", "кумыс"), "қымыз", "kumis",
     "Кумыс - напиток из кобыльего молока.",
     "Қымыз - бие сүтінен жасалатын сусын.",
     "Kumis is a drink made from mare's milk."),
    ("what", ("Шёлковый путь", "Шёлковый путь"), "Ұлы Жібек жолы", "the Silk Road",
     "Шёлковый путь - древняя торговая дорога из Китая в Европу. Он проходил и через Казахстан.",
     "Ұлы Жібек жолы - Қытайдан Еуропаға баратын ежелгі сауда жолы. Ол Қазақстан арқылы да өткен.",
     "The Silk Road was an ancient trade route from China to Europe. It also went through Kazakhstan."),
    ("what", ("Москва", "Москву"), "Мәскеу", "Moscow",
     "Москва - столица России и её самый большой город.",
     "Мәскеу - Ресейдің астанасы және ең үлкен қаласы.",
     "Moscow is the capital of Russia and its largest city."),
    ("what", ("Лондон", "Лондон"), "Лондон", "London",
     "Лондон - столица Великобритании. Он стоит на реке Темзе.",
     "Лондон - Ұлыбританияның астанасы. Ол Темза өзенінің бойында орналасқан.",
     "London is the capital of the United Kingdom. It stands on the river Thames."),
    ("what", ("Эверест", "Эверест"), "Эверест", "Everest",
     "Эверест - самая высокая гора на Земле. Его высота почти 8849 метров.",
     "Эверест - Жердегі ең биік тау. Оның биіктігі шамамен 8849 метр.",
     "Everest is the highest mountain on Earth. It is about 8849 meters high."),
    ("what", ("Тихий океан", "Тихий океан"), "Тынық мұхиты", "the Pacific Ocean",
     "Тихий океан - самый большой океан на Земле.",
     "Тынық мұхиты - Жердегі ең үлкен мұхит.",
     "The Pacific Ocean is the largest ocean on Earth."),
    ("what", ("Луна", "Луну"), "Ай", "the Moon",
     "Луна - спутник Земли. Она светит, отражая свет Солнца.",
     "Ай - Жердің серігі. Ол Күннің жарығын шағылыстырып жарқырайды.",
     "The Moon is the satellite of the Earth. It shines by reflecting the light of the Sun."),
    ("what", ("Солнце", "Солнце"), "Күн", "the Sun",
     "Солнце - это звезда. Земля вращается вокруг него за один год.",
     "Күн - жұлдыз. Жер оны бір жылда айналып шығады.",
     "The Sun is a star. The Earth goes around it in one year."),
    ("what", ("компьютер", "компьютер"), "компьютер", "a computer",
     "Компьютер - машина, которая хранит и обрабатывает информацию.",
     "Компьютер - ақпаратты сақтайтын және өңдейтін машина.",
     "A computer is a machine that stores and processes information."),
    ("what", ("интернет", "интернет"), "интернет", "the internet",
     "Интернет - всемирная сеть, которая соединяет компьютеры.",
     "Интернет - компьютерлерді байланыстыратын бүкіләлемдік желі.",
     "The internet is a worldwide network that connects computers."),
    ("what", ("нейросеть", "нейросеть"), "нейрондық желі", "a neural network",
     "Нейросеть - программа, которая учится на примерах. Я тоже нейросеть.",
     "Нейрондық желі - мысалдардан үйренетін бағдарлама. Мен де нейрондық желімін.",
     "A neural network is a program that learns from examples. I am a neural network too."),
    ("what", ("казахский язык", "казахский язык"), "қазақ тілі", "the Kazakh language",
     "Казахский язык - тюркский язык. Это государственный язык Казахстана.",
     "Қазақ тілі - түркі тілі. Ол Қазақстанның мемлекеттік тілі.",
     "Kazakh is a Turkic language. It is the state language of Kazakhstan."),
]

Q = {
    "ru": {"who": ["Кто такой {n}?", "{N} кто?", "Кто это - {n}?"],
           "what": ["Что такое {n}?", "Что это - {n}?"],
           "about": ["Расскажи про {a}.", "Что ты знаешь про {a}?", "Расскажи мне про {a}."]},
    "kk": {"who": ["{N} кім?", "{N} деген кім?", "{N} кім болған?"],
           "what": ["{N} деген не?", "{N} дегеніміз не?", "{N} не?"],
           "about": ["{N} туралы айтшы.", "{N} туралы не білесің?", "Маған {n} туралы айтып берші."]},
    "en": {"who": ["Who is {n}?", "Who was {n}?"],
           "what": ["What is {n}?", "What do you know about {n}?"],
           "about": ["Tell me about {n}.", "What do you know about {n}?"]},
}
IN_LANG = {  # «расскажи на языке X»: язык вопроса -> язык ответа -> приписка
    "ru": {"kk": [" на казахском", " по-казахски"], "en": [" на английском", " по-английски"]},
    "kk": {"ru": [" орысша"], "en": [" ағылшынша"]},
    "en": {"ru": [" in Russian"], "kk": [" in Kazakh"]},
}
FOLLOW = {  # переведи только что сказанное
    "ru": {"kk": ["Переведи на казахский.", "А по-казахски?", "Скажи это на казахском."],
           "en": ["Переведи на английский.", "А по-английски?", "Скажи это на английском."],
           "ru": ["Переведи на русский.", "А по-русски?", "Скажи это на русском."]},
    "kk": {"ru": ["Орысшаға аудар.", "Орысша айтшы.", "Мұны орысша айтшы."],
           "en": ["Ағылшыншаға аудар.", "Ағылшынша айтшы.", "Мұны ағылшынша айтшы."],
           "kk": ["Қазақшаға аудар.", "Қазақша айтшы.", "Мұны қазақша айтшы."]},
    "en": {"ru": ["Translate that into Russian.", "Say it in Russian.", "And in Russian?"],
           "kk": ["Translate that into Kazakh.", "Say it in Kazakh.", "And in Kazakh?"],
           "en": ["Translate that into English.", "Say it in English.", "And in English?"]},
}
LI = {"ru": 0, "kk": 1, "en": 2}


def _cap(s):
    return s[0].upper() + s[1:]


def ask(rnd, lang, e, kind=None):
    """Вопрос о записи e на языке lang."""
    k, (ru_n, ru_a), kk_n, en_n = e[:4]
    n = {"ru": ru_n, "kk": kk_n, "en": en_n}[lang]
    kind = kind or rnd.choice([k, "about"])
    q = rnd.choice(Q[lang][kind]).format(n=n, N=_cap(n), a=ru_a)
    return _cap(q)


def desc(e, lang):
    return e[4 + LI[lang]]


def kb_pairs(rnd, lang, n):
    """n примеров, где пользователь пишет на языке lang. (контекст, ответ)"""
    out = []
    others = [x for x in LI if x != lang]
    import os
    rev = None
    if os.environ.get("VARIETY"):   # «Какая гора самая высокая?» -> про Эверест (variety.py)
        from variety import rev_questions
        rq = rev_questions()
        rev = [(e, rq[e[1][0]][lang]) for e in KB if e[1][0] in rq]
    for _ in range(n):
        if rev and rnd.random() < 0.2:
            e, qs = rnd.choice(rev)
            q = rnd.choice(qs)
            out.append(([q[0].upper() + q[1:] if rnd.random() < 0.5 else q], desc(e, lang)))
            continue
        e = rnd.choice(KB)
        r = rnd.random()
        if r < 0.35:            # вопрос и ответ на одном языке
            out.append(([ask(rnd, lang, e)], desc(e, lang)))
        elif r < 0.6:           # «расскажи по-английски»
            tgt = rnd.choice(others)
            q = ask(rnd, lang, e, "about")
            q = q[:-1] + rnd.choice(IN_LANG[lang][tgt]) + q[-1]
            out.append(([q], desc(e, tgt)))
        elif r < 0.9:           # переведи только что сказанное
            src = rnd.choice([lang, lang, rnd.choice(others)])
            tgt = rnd.choice([x for x in LI if x != src])
            q = ask(rnd, lang, e)
            if src != lang:
                q = q[:-1] + rnd.choice(IN_LANG[lang][src]) + q[-1]
            out.append(([q, desc(e, src), rnd.choice(FOLLOW[lang][tgt])], desc(e, tgt)))
        else:                   # тот же вопрос, но собеседник раньше спросил о другом
            e2 = rnd.choice(KB)
            out.append(([ask(rnd, lang, e2), desc(e2, lang), ask(rnd, lang, e)], desc(e, lang)))
    return out


if __name__ == "__main__":
    rnd = random.Random(0)
    for lg in LI:
        for c, a in kb_pairs(rnd, lg, 4):
            print(lg, c, "->", a)
