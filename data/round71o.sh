cd /home/user/neuro
# 71o: разговор. От 71n, учитель 71n (KL — ничего не терять); живого разговора и личности втрое больше (PERSONA_DIV=2 вместо 5... каждый второй пример)
TEACHER=data/model_ft71n.pt KD_W=1.0 PERSONA_DIV=2 VARIETY=1 HELP_P=0.2 LIFE_P=0.15 THREADS=4 STEPS=250 LR=2e-5 CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh data/model_ft71n.pt data/model_ft71o.pt
