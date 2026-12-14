"""
Шаг 2. Токенизатор BPE (Byte-Pair Encoding), написанный с нуля.

Идея: начинаем с отдельных символов, а затем много раз находим самую частую
пару соседних кусочков и склеиваем её в новый токен. Так получаются слоги,
части слов и целые частые слова.

Специальные токены:
  <pad>  — заглушка
  <unk>  — неизвестный символ
  <sep>  — начало реплики (разделитель между репликами в диалоге)
  <eod>  — конец диалога
  <txt>  — начало обычного текста (не диалога): статьи, отзывы

Языки: русский, казахский, английский.
"""
import json
import re
from collections import Counter, defaultdict

SPECIALS = ["<pad>", "<unk>", "<sep>", "<eod>", "<txt>"]
PAD, UNK, SEP, EOD, TXT = 0, 1, 2, 3, 4

# разбиваем текст на «слова»: пробел прилипает к началу следующего слова
L = "А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіA-Za-z"
DIGITS = re.compile(r" ?[0-9]+")
WORD_RE = re.compile(rf" ?[{L}]+| ?[0-9]+| ?[^\s{L}0-9]+|\s+")


def split_words(text):
    return WORD_RE.findall(text)


class BPETokenizer:
    def __init__(self):
        self.vocab = list(SPECIALS)  # id -> строка
        self.merges = []  # список пар (a, b) в порядке обучения
        self._rebuild()

    def _rebuild(self):
        self.tok2id = {t: i for i, t in enumerate(self.vocab)}
        self.rank = {pair: i for i, pair in enumerate(self.merges)}
        self.cache = {}

    # ---------------- обучение ----------------
    def train(self, text, vocab_size=4096, min_char_freq=50, verbose=True):
        words = Counter(split_words(text))
        chars = Counter()
        for w, c in words.items():
            for ch in w:
                chars[ch] += c
        alphabet = sorted(ch for ch, c in chars.items() if c >= min_char_freq)
        self.vocab = list(SPECIALS) + alphabet
        alpha = set(alphabet)

        # каждое слово — список кусочков
        wlist = []  # [(кусочки, частота)]
        for w, c in words.items():
            if all(ch in alpha for ch in w):
                wlist.append(([ch for ch in w], c))

        # счётчик пар и индекс «в каких словах встречается пара»
        pair_cnt = defaultdict(int)
        where = defaultdict(set)
        for i, (sym, c) in enumerate(wlist):
            for a, b in zip(sym, sym[1:]):
                pair_cnt[(a, b)] += c
                where[(a, b)].add(i)

        while len(self.vocab) < vocab_size and pair_cnt:
            best = max(pair_cnt, key=pair_cnt.get)
            if pair_cnt[best] < 2:
                break
            a, b = best
            new = a + b
            self.merges.append(best)
            self.vocab.append(new)
            for i in list(where[best]):
                sym, c = wlist[i]
                # убираем старые пары этого слова
                for p in zip(sym, sym[1:]):
                    pair_cnt[p] -= c
                    if pair_cnt[p] <= 0:
                        del pair_cnt[p]
                    where[p].discard(i)
                # склеиваем
                out, j = [], 0
                while j < len(sym):
                    if j < len(sym) - 1 and sym[j] == a and sym[j + 1] == b:
                        out.append(new)
                        j += 2
                    else:
                        out.append(sym[j])
                        j += 1
                wlist[i] = (out, c)
                for p in zip(out, out[1:]):
                    pair_cnt[p] += c
                    where[p].add(i)
            where.pop(best, None)
            if verbose and len(self.vocab) % 500 == 0:
                print(f"  словарь {len(self.vocab)}: последний токен {new!r}")
        self._rebuild()

    # ---------------- кодирование ----------------
    def _encode_word(self, w):
        if w in self.cache:
            return self.cache[w]
        if DIGITS.fullmatch(w):
            # числа — по одной цифре («68» -> « 6», «8»): так модели проще считать
            ids = [self.tok2id[w[:2] if w[0] == " " else w[0]]] + [self.tok2id[c] for c in w[2 if w[0] == " " else 1:]]
            self.cache[w] = ids
            return ids
        sym = list(w)
        while len(sym) > 1:
            best, best_rank = None, None
            for k in range(len(sym) - 1):
                r = self.rank.get((sym[k], sym[k + 1]))
                if r is not None and (best_rank is None or r < best_rank):
                    best, best_rank = k, r
            if best is None:
                break
            sym = sym[:best] + [sym[best] + sym[best + 1]] + sym[best + 2:]
        ids = [self.tok2id.get(s, UNK) for s in sym]
        if len(self.cache) < 500_000:
            self.cache[w] = ids
        return ids

    def encode(self, text):
        ids = []
        for w in split_words(text):
            ids.extend(self._encode_word(w))
        return ids

    def decode(self, ids):
        out = []
        for i in ids:
            if i >= len(SPECIALS):
                out.append(self.vocab[i])
            elif i == UNK:          # в словаре нет «/», он кодируется как UNK (код: </script>, a / b)
                out.append("/")
        return "".join(out)

    # ---------------- сохранение ----------------
    def save(self, path):
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"vocab": self.vocab, "merges": self.merges}, f, ensure_ascii=False)

    @classmethod
    def load(cls, path):
        t = cls()
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        t.vocab = d["vocab"]
        t.merges = [tuple(m) for m in d["merges"]]
        t._rebuild()
        return t


def encode_dialog(tok, turns):
    """Диалог -> токены: <sep> реплика <sep> реплика ... """
    ids = []
    for t in turns:
        ids.append(SEP)
        ids.extend(tok.encode(" " + t))
    return ids


def read_dialogs(path):
    for block in open(path, encoding="utf-8").read().split("\n\n"):
        turns = [t for t in block.split("\n") if t]
        if len(turns) >= 2:
            yield turns


if __name__ == "__main__":
    import random
    import sys
    import time

    import numpy as np

    random.seed(0)
    ru = open("data/corpus.txt", encoding="utf-8").read()
    en = open("data/dlg_en.txt", encoding="utf-8").read()
    kk_txt = open("data/txt_kk.txt", encoding="utf-8").read()
    kk_dlg = open("data/dlg_kk.txt", encoding="utf-8").read()

    # словарь учим на равных долях трёх языков
    t0 = time.time()
    tok = BPETokenizer()
    sample = ru[:6_000_000] + en[:6_000_000] + kk_txt[:4_500_000] + kk_dlg[:1_500_000]
    tok.train(sample, vocab_size=int(sys.argv[1]) if len(sys.argv) > 1 else 8192)
    tok.save("data/tokenizer.json")
    print(f"обучен за {time.time() - t0:.0f} с, размер словаря {len(tok.vocab)}")

    def save(name, ids):
        arr = np.array(ids, dtype=np.uint16)
        n_val = len(arr) // 100
        arr[:-n_val].tofile(f"data/{name}_train.bin")
        arr[-n_val:].tofile(f"data/{name}_val.bin")
        print(f"  {name}: {len(arr):,} токенов")

    for name, path in [("ru", "data/corpus.txt"), ("en", "data/dlg_en.txt")]:
        ids = []
        for turns in read_dialogs(path):
            ids += encode_dialog(tok, turns) + [EOD]
        save(name, ids)
    # казахский: тексты (<txt> ... <eod>) вперемешку с мини-диалогами
    items = [("t", line) for line in kk_txt.split("\n") if line]
    items += [("d", turns) for turns in read_dialogs("data/dlg_kk.txt")]
    random.shuffle(items)
    ids = []
    for kind, x in items:
        ids += ([TXT] + tok.encode(" " + x) if kind == "t" else encode_dialog(tok, x)) + [EOD]
    save("kk", ids)
    for s in ["Привет! Как у тебя дела?", "Сәлем! Қалың қалай? Бүгін не істейсің?", "Hi! How are you doing today?"]:
        print(s, "->", [tok.vocab[i] for i in tok.encode(" " + s)])
