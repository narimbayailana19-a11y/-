"""Блокнот Kaggle, который запускается по API: клонирует ветку kaggle вне Output и учит AID 1 Hard."""
import os
import subprocess

os.environ.setdefault("HOURS", "11")
subprocess.run("rm -rf /tmp/aid && git clone -q -b kaggle --depth 1 https://github.com/narimbayailana19-a11y/- /tmp/aid",
               shell=True, check=True)
subprocess.run("cd /tmp/aid && python -u kaggle_run.py", shell=True, check=True)
