cd /home/user/neuro
# 52M, следующий раунд: математика + советы/рецепты (больше формулировок); потом все экзамены
IN=${1:-data/model_ft52a.pt}; OUT=${2:-data/model_ft52b.pt}; T=$(basename $OUT .pt)
echo "== раунд: $IN -> $OUT $(date +%T)"
CROSS_N=${CROSS_N:-80000} MATH_CARRY=0.75 MATH_BORROW=0.75 MATH_OPS=${MATH_OPS:-0.45,0.43,0.04,0.04,0.02,0.02} MATH_N=${MATH_N:-600000} MEMORY_N=${MEMORY_N:-60000} LONG_N=${LONG_N:-300000} MEM_NOT_P=${MEM_NOT_P:-0.15} MEM_TOPIC_P=${MEM_TOPIC_P:-0.2} OLD_P=${OLD_P:-0} KK_DIV=${KK_DIV:-8} DD_REP=${DD_REP:-0} MULTI_DIV=2 ACCUM=4 \
  python3 -u finetune.py train ${STEPS:-1500} $IN ${LR:-1.5e-4} > data/${T}_out.txt 2>&1 || { echo "FINETUNE FAILED"; exit 1; }
cp data/model_ft.pt $OUT; M=$(basename $OUT)
bash data/evals.sh $M $T
