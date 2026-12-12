cd /home/user/neuro
# мягкий раунд с разнообразными вопросами: от 71d, 300 шагов, LR 4e-5 (71e было 600 шагов, 5e-5)
VARIETY=1 THREADS=4 STEPS=300 LR=4e-5 CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh data/model_ft71d.pt data/model_ft71i.pt
