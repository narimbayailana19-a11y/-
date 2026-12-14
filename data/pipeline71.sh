cd /home/user/neuro
# 71M (AID Easy free plus): раунд дообучения IN -> OUT; код (CODE_N), подробные ответы (LONGER); потом все экзамены
IN=${1:-data/model_grown71.pt}; OUT=${2:-data/model_ft71a.pt}; T=$(basename $OUT .pt)
export TOK=data/tokenizer3.json MAX_NEW=${MAX_NEW:-200} MAX_NEW_LONG=${MAX_NEW_LONG:-340}
echo "== раунд: $IN -> $OUT $(date +%T)"
MEM_NOT_P=0.15 MEM_TOPIC_P=0.2 OLD_P=${OLD_P:-0.5} KK_DIV=${KK_DIV:-24} DD_REP=${DD_REP:-3} MEMORY_N=${MEMORY_N:-320000} \
MATH_OPS=${MATH_OPS:-0.47,0.47,0.01,0.01,0.02,0.02} CROSS_N=${CROSS_N:-170000} MATH_N=${MATH_N:-400000} LONG_N=${LONG_N:-380000} \
CODE_N=${CODE_N:-150000} LONGER=${LONGER:-0.7} MATH_CARRY=0.75 MATH_BORROW=0.75 MULTI_DIV=${MULTI_DIV:-2} ACCUM=${ACCUM:-8} \
  python3 -u finetune.py train ${STEPS:-1200} $IN ${LR:-8e-5} > data/${T}_out.txt 2>&1 || { echo "FINETUNE FAILED"; exit 1; }
cp data/model_ft.pt $OUT
