# AID 1 Hard на процессоре этой машины, пока нет результата с Kaggle: куски по 110 минут, каждый продолжает предыдущий
cd /home/user/neuro
INIT=data/model_hard_cpu.pt; [ -f $INIT ] || INIT=data/model_normal38.pt
INIT=$INIT OUT=data/model_hard_cpu.pt MIX=hard_wiki_ru:0.24,hard_wiki_kk:0.1,hard_wiki_en:0.1,hard_fwedu:0.2,hard_fw2_kk:0.1,ru:0.12,en:0.06,kk:0.05,math:0.03 \
CTX=512 MICRO=4 ACCUM=8 LR=1e-4 WARMUP=10 TIME_MIN=105 SAVE_MIN=15 THREADS=4 OMP_NUM_THREADS=4 SEED=$RANDOM \
python3 -u hard_pretrain.py > data/hard_cpu_live.txt 2>&1; cat data/hard_cpu_live.txt >> data/hard_cpu_log.txt
