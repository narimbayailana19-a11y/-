cd /home/user/neuro
# AID 1 Hard на CPU: тексты + 30% диалогов (hard_chat, выгрузка finetune DUMP), чтобы не разучивался разговаривать
INIT=data/model_hard_cpu2.pt; [ -f $INIT ] || INIT=data/model_hard2.pt
INIT=$INIT OUT=data/model_hard_cpu2.pt MIX=hard_chat:0.3,hard_wiki_ru:0.2,hard_wiki_kk:0.08,hard_wiki_en:0.08,hard_fwedu:0.16,hard_fw2_kk:0.08,ru:0.05,en:0.02,kk:0.02,math:0.01 \
CTX=512 MICRO=4 ACCUM=8 LR=${LR:-6e-5} WARMUP=10 TIME_MIN=${TIME_MIN:-105} SAVE_MIN=15 THREADS=4 OMP_NUM_THREADS=4 SEED=$RANDOM \
python3 -u hard_pretrain.py > data/hard_cpu_live.txt 2>&1; cat data/hard_cpu_live.txt >> data/hard_cpu_log.txt
