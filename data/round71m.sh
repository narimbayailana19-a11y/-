cd /home/user/neuro
# 71m: от 71h, учитель 71d (KL — чтобы не забывать старое), разнообразные вопросы + быт
TEACHER=data/model_ft71d.pt KD_W=1.0 VARIETY=1 LIFE_P=0.25 THREADS=4 STEPS=400 LR=3e-5 CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh data/model_ft71h.pt data/model_ft71m.pt
