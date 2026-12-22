"""AID 1 Hard на бесплатной видеокарте Kaggle. Запуск в блокноте Kaggle одной ячейкой:

    !git clone -q -b kaggle --depth 1 https://github.com/narimbayailana19-a11y/- aid && cd aid && python kaggle_run.py

Что делает:
  1. собирает стартовую модель (Normal) и старые обучающие тексты из частей в ветке kaggle;
  2. качает с Hugging Face Википедию (ru, kk, en), учебные статьи FineWeb-Edu и казахский FineWeb-2
     и превращает их в токены (prepare_hard.py);
  3. учит модель на видеокарте (hard_pretrain.py) до HOURS часов, каждые 90 минут сохраняя результат;
  4. каждое сохранение отправляет в ветку hard-out того же репозитория на GitHub
     (нужен секрет Kaggle GH_TOKEN — ключ GitHub с правом записи в этот репозиторий).

Google Colab (T4): ключ из секретов Colab передаётся переменной GH_TOKEN, сеансы короче, поэтому
HOURS=4 SAVE_MIN=30 DATA_SCALE=0.35. Повторный запуск продолжает с последнего сохранения в hard-out.
"""
import glob
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

REPO = "narimbayailana19-a11y/-"
HOURS = float(os.environ.get("HOURS", 11))
HF = "https://huggingface.co/datasets"
SOURCES = {   # имя: (файлы, сколько токенов взять)
    "wiki_ru": ([f"wikimedia/wikipedia/resolve/main/20231101.ru/train-{i:05d}-of-00021.parquet" for i in range(5)], 300e6),
    "wiki_kk": (["wikimedia/wikipedia/resolve/main/20231101.kk/train-00000-of-00001.parquet"], 120e6),
    "wiki_en": ([f"wikimedia/wikipedia/resolve/main/20231101.en/train-{i:05d}-of-00041.parquet" for i in range(3)], 150e6),
    "fwedu": ([f"HuggingFaceFW/fineweb-edu/resolve/main/sample/10BT/{i:03d}_00000.parquet" for i in range(3)], 300e6),
    "fw2_kk": (["HuggingFaceFW/fineweb-2/resolve/main/data/kaz_Cyrl/train/000_00000.parquet"], 200e6),
}
MIX = "hard_chat:0.25,hard_wiki_ru:0.2,hard_wiki_kk:0.08,hard_wiki_en:0.08,hard_fwedu:0.18,hard_fw2_kk:0.08,ru:0.07,en:0.03,kk:0.02,math:0.01"


def sh(cmd):
    print("$", cmd.replace(token(), "***") if token() else cmd, flush=True)
    return subprocess.run(cmd, shell=True, check=False).returncode


_tok = None


def token():
    """Ключ GitHub из секретов Kaggle (Add-ons → Secrets → GH_TOKEN) или из переменной окружения."""
    global _tok
    if _tok is None:
        _tok = os.environ.get("GH_TOKEN", "")
        if not _tok:
            try:
                from kaggle_secrets import UserSecretsClient
                _tok = UserSecretsClient().get_secret("GH_TOKEN")
            except Exception as e:
                print("секрет GH_TOKEN не найден — результат останется только в Output блокнота:", e)
                _tok = ""
    return _tok


def push():
    """Модель в float16 частями по 90 МБ — в ветку hard-out (файлы больше 100 МБ GitHub не принимает)."""
    if not token():
        return
    os.makedirs("out", exist_ok=True)
    for f in glob.glob("out/part*"):
        os.remove(f)
    sh("split -b 90m -d data/model_hard.pt out/part")
    sh("cp data/hard_log.txt out/ 2>/dev/null; true")
    url = f"https://x-access-token:{token()}@github.com/{REPO}.git"
    sh(f"cd out && (test -d .git || (git init -q && git checkout -q -b hard-out)) && git add -A && "
       f"git -c user.name=kaggle -c user.email=kaggle@localhost commit -q -m 'AID 1 Hard checkpoint' --allow-empty && "
       f"git push -q -f {url} hard-out")


def main():
    t_start = time.time()
    if len(sys.argv) > 1 and sys.argv[1] == "push":
        return push()
    import torch
    if not torch.cuda.is_available() and not os.environ.get("ALLOW_CPU"):
        sys.exit("Нет видеокарты. Colab: Среда выполнения → Сменить среду выполнения → T4 GPU. "
                 "Kaggle: Settings → Accelerator → GPU T4 x2.")
    os.makedirs("data/ext", exist_ok=True)
    if token():
        os.environ["GH_TOKEN"] = token()   # чтобы и сохранения из hard_pretrain.py видели ключ
        sh(f"git ls-remote https://x-access-token:{token()}@github.com/{REPO}.git HEAD >/dev/null && echo ключ GitHub работает")
    # 1. стартовая модель и старые тексты — из частей
    if subprocess.run(f"git ls-remote --exit-code --heads https://github.com/{REPO}.git hard-out", shell=True,
                      stdout=subprocess.DEVNULL).returncode == 0:   # есть прошлое сохранение — продолжаем с него
        sh(f"rm -rf prev && git clone -q -b hard-out --depth 1 https://github.com/{REPO}.git prev")
        sh("cat prev/part* > data/model_init.pt")
        print("продолжаем с последнего сохранения (ветка hard-out)")
    else:
        sh("cat ckpt/model.part* > data/model_init.pt")
    for name in ("ru", "en", "kk", "math", "hard_chat"):
        for split in ("train", "val"):
            sh(f"cat bins/{name}_{split}.bin.part* > data/{name}_{split}.bin")
    sh("nvidia-smi --query-gpu=name,memory.total --format=csv")

    # 2. новые тексты: качаем параллельно, кодируем по источнику
    def fetch(path):
        out = "data/ext/" + path.replace("/", "_")
        if not os.path.exists(out):
            sh(f"curl -sfL --retry 5 -o {out} {HF}/{path}")
        return out
    for k, (files, n) in SOURCES.items():   # по одному источнику: скачать, закодировать, удалить (диск Kaggle ~20 ГБ)
        with ThreadPoolExecutor(6) as ex:
            local = [f for f in ex.map(fetch, files) if os.path.exists(f)]
        if local:
            sh(f"python prepare_hard.py {k} {' '.join(local)} --tokens {n * float(os.environ.get('DATA_SCALE', 1)):.0f} --procs {os.cpu_count() or 2}")
        for f in local:
            os.remove(f)
    # источники, которые не скачались, выкидываем из смеси
    mix = ",".join(x for x in MIX.split(",") if os.path.exists(f"data/{x.split(':')[0]}_train.bin"))
    print("смесь:", mix, flush=True)
    # 3. обучение: всё оставшееся время, минус 25 минут на последнее сохранение и отправку
    left = HOURS * 60 - (time.time() - t_start) / 60 - 25
    env = (f"INIT=data/model_init.pt OUT=data/model_hard.pt MIX={mix} CTX=1024 MICRO=8 ACCUM=8 LR=2e-4 WARMUP=100 "
           f"TIME_MIN={left:.0f} SAVE_MIN={os.environ.get('SAVE_MIN', 90)} SAVE_HALF=1 ON_SAVE='python kaggle_run.py push'")
    sh(f"{env} python -u hard_pretrain.py 2>&1 | tee data/hard_log.txt")
    push()
    sh("cp data/model_hard.pt /kaggle/working/ 2>/dev/null; cp data/hard_log.txt /kaggle/working/ 2>/dev/null; true")
    print("готово: модель в ветке hard-out на GitHub и в Output блокнота")


if __name__ == "__main__":
    main()
