"""Какую игру просили и какая вышла: простые признаки по тексту просьбы и по скрипту страницы (те же правила в web/index.html)."""
import re

ASK = [("snake", r"змейк|змею|змея|змеё|змее|snake|жылан"),
       ("ttt", r"крестик|нолик|tic.?tac|noughts|айқыш"),
       ("rps", r"камен|ножниц|цу-?е-?фа|rock|scissors|roshambo|қайшы|тас,"),
       ("catch", r"поймай|лови|catch|ұста|квадрат|шаршы|square|меткост|ловкост|дәлдік"),
       ("guess", r"угада|отгада|guess|сан(ды)? та[пб]|ойлаған сан|guess (the|a) number"),
       ("reaction", r"реакци|reaction|reflex|рефлекс|зелён|зелен|green|жасыл"),
       ("stopwatch", r"секундомер|секундамер|засекалк|stop ?watch|timer|таймер|уақыт өлшег"),
       ("dice", r"кубик|\bкости|dice|\bdie\b|сүйе"),
       ("coin", r"монет|орёл|орел|решк|coin|heads|tails|тиын|елтаңба"),
       ("quiz", r"викторин|quiz|пример|есеп|математ|math"),
       ("clicker", r"кликер|clicker|клик|click|тапалк|тыкалк|нажат|басу|счётчик|счетчик|counter")]
CODE = [("snake", r"unshift"),
        ("ttt", r"\[0,\s*1,\s*2\]|<\s*9\b"),
        ("rps", r"%\s*3\b"),
        ("guess", r"secret"),
        ("reaction", r"Date\.now\(\)"),
        ("catch", r"style\.left"),
        ("stopwatch", r"setInterval"),
        ("quiz", r"function next\b|next\(\)"),
        ("dice", r"rolled|выпало|түсті|\*\s*(6|12|20)\)"),
        ("coin", r"<\s*0\.5"),
        ("clicker", r"\+\+")]


def asked_kind(q):
    q = q.lower()
    return next((k for k, r in ASK if re.search(r, q)), None)


def game_kind(html):
    js = " ".join(re.findall(r"<script[^>]*>(.*?)</script>", html, re.S | re.I)) or html
    return next((k for k, r in CODE if re.search(r, js)), None)
