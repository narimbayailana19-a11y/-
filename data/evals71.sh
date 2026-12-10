cd /home/user/neuro
# все экзамены модели 3 (словарь tokenizer3, длинные ответы) + код и подробность; $1 — файл модели в data/, $2 — метка
export TOK=data/tokenizer3.json MAX_NEW=${MAX_NEW:-200} MAX_NEW_LONG=${MAX_NEW_LONG:-340} PATH=/opt/node22/bin:$PATH
M=$1; T=$2
bash data/evals3.sh $M $T
MODEL=$M python3 eval_code.py > data/ev_${T}_code.txt 2>&1
MODEL=$M python3 eval_len.py > data/ev_${T}_len.txt 2>&1
for f in math help life mem cross lang chat code len; do echo "$f: $(tail -1 data/ev_${T}_$f.txt)"; done
echo "== ВСЁ ГОТОВО $(date +%T)"
