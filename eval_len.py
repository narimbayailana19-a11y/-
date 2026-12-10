"""Насколько подробно отвечает модель: средняя длина ответа (в словах) на вопросы «как?», «почему?», просьбы о совете
и «расскажи подробно» на трёх языках. Модель сравнивается в своих настройках (MAX_NEW, MAX_NEW_LONG)."""
import os, re, sys
import torch
os.environ.setdefault("MODEL", sys.argv[1] if len(sys.argv) > 1 else "model.pt")
import chat

QS = ["Почему небо голубое?", "Как сварить гречку?", "Что делать, если болит горло?", "Расскажи подробно про Абая",
      "Как приготовить плов?", "Почему идёт дождь?", "Как погладить рубашку?", "Посоветуй, как лучше учить английский",
      "Неге аспан көк?", "Палауды қалай пісіреміз?", "Абай туралы толығырақ айтып бер", "Тамағым ауырса не істеймін?",
      "Why is the sky blue?", "How do I cook rice?", "Tell me about Abai in detail", "What should I do if I have a sore throat?"]
torch.manual_seed(int(os.environ.get("SEED", 0)))
words = []
for q in QS:
    r = chat.reply([q]); n = len(re.findall(r"\w+", r)); words.append(n)
    print(f"{n:4d} | {q} → {r}")
print(f"ВСЕГО: {sum(words) / len(words):.1f} слов в среднем")
