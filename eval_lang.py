"""Язык ответа: 20 разговоров, считаем ответы не на том языке (python3 eval_lang.py on)."""
import random, chat
from lang import lang_of, target_lang
convs = [["сәлем"],["қалайсың?"],["атың кім?"],["не істеп жатырсың?"],["Абай кім?"],["рахмет"],
 ["привет"],["как дела?"],["что делаешь?"],["Кто такой Гагарин?"],
 ["hi"],["how are you?"],["what are you doing?"],["Who is Abai?"],
 ["привет","Привет! Рад тебя видеть.","сәлем"],["hi","Hello.","как дела?"],["сәлем","Сәлем!","how are you?"],
 ["Как дела?","Хорошо.","Қазір не істеп жатырсың?"],["Who are you?","I'm Aid.","Ты кто?"],["Абай кім?","Абай Құнанбаев - ұлы қазақ ақыны.","а Пушкин?"]]
def run(on):
    if not on: chat.target_lang = lambda h: None
    bad = 0
    for c in convs:
        r = chat.reply(c); w = lang_of(chat.normalize(c[-1])); g = lang_of(r)
        ok = g in (w, None); bad += not ok
        print(('  ' if ok else '✗ ') + c[-1], '->', r, flush=True)
    print('НЕ ТОТ ЯЗЫК:', bad, 'из', len(convs), flush=True)
import sys; random.seed(0); import torch; torch.manual_seed(0)
run(sys.argv[1] == "on")
