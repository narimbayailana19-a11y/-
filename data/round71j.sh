cd /home/user/neuro
# дообучение 71h на быте: LIFE_P=0.4 тем — рецепты и быт; мягко, 250 шагов, LR 3e-5
VARIETY=1 LIFE_P=0.4 THREADS=3 STEPS=250 LR=3e-5 CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh data/model_ft71h.pt data/model_ft71j.pt
