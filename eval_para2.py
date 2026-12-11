"""Вопрос своими словами на ОТЛОЖЕННЫХ темах (variety.HOLD_OUT): к этим темам новых формулировок
в обучении нет совсем, так что здесь видно, понимает ли модель непривычные вопросы сама.
Засчитано, если в ответе есть слово по теме."""
import os
import torch

TESTS = [
    ("трава почему зелёная вообще", ["хлорофилл", "свет"]),
    ("а море отчего солёное", ["рек", "сол", "камн"]),
    ("самолёт тяжёлый, как он в воздухе держится", ["крыл", "подъём", "скорост"]),
    ("звёзды почему светятся ночью", ["газ", "горяч", "свет"]),
    ("фотосинтез это что вообще", ["свет", "кислород", "растени", "сахар"]),
    ("хочу бегать начать, с чего", ["минут", "ходьб", "недел"]),
    ("чай как правильно заваривать", ["минут", "кипят", "заварк", "вод"]),
    ("не могу вставать рано, что посоветуешь", ["ложись", "будильник", "время"]),
    ("руки как мыть правильно, сколько секунд", ["мыл", "секунд"]),
    ("взял котёнка, как за ним ухаживать", ["корм", "вод", "лоток", "ветеринар"]),
    ("Шөп неліктен жасыл болады?", ["хлорофилл", "жарық"]),
    ("Ұшақ ауада қалай ұсталып тұрады?", ["қанат", "көтеру"]),
    ("Таңертең ерте тұра алмаймын, не істеймін?", ["жат", "оятқыш", "уақыт"]),
    ("Мысық алдым, оны қалай күтемін?", ["жем", "су", "науа", "ветеринар"]),
    ("Картопты қуыру үшін не істеймін?", ["картоп", "май", "минут", "қуыр"]),
    ("Көйлек мыжылған, оны қалай үтіктеймін?", ["үтік", "жаға", "жең", "температура"]),
    ("Түймем үзіліп кетті, қалай қадаймын?", ["ине", "жіп", "тесік"]),
    ("Қарбыз піскенін қалай білемін?", ["сары", "сабақ", "дауыс", "ауыр"]),
    ("Үйде жарық сөніп қалды, енді не істеймін?", ["көрші", "автомат", "қоңырау", "тоңазытқыш"]),
    ("Раковинадан су кетпей тұр", ["вантуз", "сода", "сифон", "ыстық"]),
    ("grass is green why", ["chlorophyll", "light"]),
    ("why's the ocean salty", ["river", "salt", "rock"]),
    ("planes are so heavy, how do they stay up", ["wing", "lift", "fast"]),
    ("want to get into running, how do i start", ["minute", "walk", "week"]),
    ("pancakes thin ones, how do i make them", ["milk", "egg", "flour", "pan"]),
    ("oats for breakfast, how do i cook them", ["milk", "oat", "minute"]),
    ("button came off my shirt, how do i fix it", ["needle", "thread", "hole"]),
    ("watermelon - how do i know it's ripe", ["yellow", "stem", "sound", "heavy"]),
    ("i'm lost and don't know where i am", ["map", "calm", "ask", "phone"]),
    ("dishes piled up, fastest way to wash them", ["glass", "plate", "pan", "food", "soda"]),
]


def _seen():
    from help_data import HELP
    from knowledge_long import EXPLAIN
    from variety import all_questions
    qs = {q.lower() for e in HELP for v in e[0].values() for q in v}
    qs |= {q.lower() for e in EXPLAIN for v in e[0].values() for q in v}
    return qs | {q.lower() for q in all_questions()}


if __name__ == "__main__":
    assert not [q for q, _ in TESTS if q.lower() in _seen()], "вопрос попал в обучение"
    import chat
    torch.manual_seed(int(os.environ.get("SEED", 0)))
    ok = 0
    for q, keys in TESTS:
        r = chat.reply([q]); hit = any(k in r.lower() for k in keys); ok += hit
        print(("✓" if hit else "✗"), q, "→", r, flush=True)
    print(f"ВСЕГО: {ok} / {len(TESTS)}")
