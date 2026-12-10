cd /home/user/neuro
# все экзамены + советы, перевод и память ещё на двух зёрнах (суммы по трём)
M=$1; T=$2
[ data/ev_${T}_chat.txt -nt data/$M ] || bash data/evals.sh $M $T   # уже проверено — не повторяем
for s in 1 2; do
  SEED=$s MODEL=$M python3 eval_help.py > data/ev_${T}_help_s$s.txt 2>&1
  SEED=$s python3 eval_cross.py $M 6 > data/ev_${T}_cross_s$s.txt 2>&1
  SEED=$s python3 eval_memory.py $M 10 > data/ev_${T}_mem_s$s.txt 2>&1
done
for f in help cross mem; do echo "$f x3: $(for x in "" _s1 _s2; do tail -1 data/ev_${T}_$f$x.txt | grep -o '[0-9]* /' | tr -d ' /'; done | paste -sd+ | bc)"; done
echo "== ТРИ ЗЕРНА ГОТОВО"
