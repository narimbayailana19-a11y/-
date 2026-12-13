cd /home/user/neuro
# 71n: от 71m, учитель 71d; больше советов (HELP_P) и немного быта, мягко
TEACHER=data/model_ft71d.pt KD_W=1.0 VARIETY=1 HELP_P=0.25 LIFE_P=0.15 THREADS=4 STEPS=250 LR=2e-5 CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh data/model_ft71m.pt data/model_ft71n.pt
