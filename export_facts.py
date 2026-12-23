"""Справочник фактов для сайта: web/facts.json = [[[вопросы], ответ], ...] из science_data.py и recipes_data.py."""
import json

from science_data import pairs

groups = {}
for q, a in pairs():
    qs = groups.setdefault(a, [])
    if q not in qs:
        qs.append(q)
json.dump([[qs, a] for a, qs in groups.items()], open("web/facts.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"фактов: {len(groups)}, вопросов: {sum(map(len, groups.values()))}")
