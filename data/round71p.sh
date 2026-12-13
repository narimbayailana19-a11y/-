cd /home/user/neuro
# 71p: перевод. От 71n, учитель 71n (KL только там, где учитель прав: KD_GATE); большой словарь + казахские пары OPUS (TR_BIG), втрое больше перевода (TR_N)
TR_BIG=1 TR_N=270000 TEACHER=data/model_ft71n.pt KD_W=1.0 KD_GATE=1 VARIETY=1 HELP_P=0.2 LIFE_P=0.15 THREADS=4 STEPS=300 LR=3e-5 CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh data/model_ft71n.pt data/model_ft71p.pt
