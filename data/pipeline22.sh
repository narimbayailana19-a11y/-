cd /home/user/neuro
# 52M «AID 1 Easy free»: общее дообучение на всех данных (с рецептами и бытом) и все экзамены
IN=${1:-data/model_base52.pt}; OUT=${2:-data/model_ft52a.pt}; T=$(basename $OUT .pt)
echo "== дообучение: $IN -> $OUT $(date +%T)"
CROSS_N=150000 MATH_CARRY=0.6 MATH_BORROW=0.6 MATH_N=400000 MEMORY_N=80000 LONG_N=200000 MULTI_DIV=2 ACCUM=4 \
  python3 -u finetune.py train ${STEPS:-3000} $IN ${LR:-3e-4} > data/${T}_out.txt 2>&1 || { echo "FINETUNE FAILED"; exit 1; }
cp data/model_ft.pt $OUT; M=$(basename $OUT)
bash data/evals.sh $M $T
