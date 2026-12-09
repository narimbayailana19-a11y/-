cd /home/user/neuro
echo "== рост 16 -> 28 слоёв: $(date +%T)"
[ -f data/model_grown52.pt ] || python3 grow.py data/model_base32.pt data/model_grown52.pt 28 512 || exit 1
echo "== общие тексты: $(date +%T)"
INIT=${INIT:-data/model_grown52.pt} BATCH=16 LR=4e-4 WARMUP=200 STEP0=21000 python3 -u train.py ${STEPS:-1500} > data/train52_out.txt 2>&1 || { echo "PRETRAIN FAILED"; exit 1; }
cp data/model.pt data/model_base52.pt
echo "== ГОТОВО $(date +%T)"
