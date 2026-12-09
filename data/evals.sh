cd /home/user/neuro
# все экзамены модели $1, результаты в data/ev_$2_*.txt
M=$1; T=$2
echo "== проверки $M: $(date +%T)"
python3 eval_math.py $M 20 > data/ev_${T}_math.txt
MODEL=$M python3 eval_help.py > data/ev_${T}_help.txt 2>&1
MODEL=$M python3 eval_life.py > data/ev_${T}_life.txt 2>&1
python3 eval_memory.py $M 10 > data/ev_${T}_mem.txt
python3 eval_cross.py $M 6 > data/ev_${T}_cross.txt
MODEL=$M python3 eval_lang.py on > data/ev_${T}_lang.txt 2>&1
MODEL=$M python3 eval_chat.py > data/ev_${T}_chat.txt 2>&1
echo "== ВСЁ ГОТОВО $(date +%T)"
for f in math help life mem cross lang chat; do echo "$f: $(tail -1 data/ev_${T}_$f.txt)"; done
