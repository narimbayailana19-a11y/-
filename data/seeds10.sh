cd /home/user/neuro
# ещё 5 зёрен (5..9) для советов и перевода: старая Easy free и 71m — чтобы отличить разницу от случайного разброса
export TOK=data/tokenizer3.json MAX_NEW=200 MAX_NEW_LONG=340 THREADS=1
for M in model_ft52ln.pt model_ft71m.pt; do T=$(basename $M .pt)
  ( for s in 5 6 7 8 9; do SEED=$s MODEL=$M python3 eval_help.py > data/ev_${T}_help_s$s.txt 2>&1; done ) &
  ( for s in 5 6 7 8 9; do SEED=$s python3 eval_cross.py $M 6 > data/ev_${T}_cross_s$s.txt 2>&1; done ) &
done; wait
for T in model_ft52ln model_ft71m; do for f in help cross; do
  echo "$T $f x10: $(for x in "" _s1 _s2 _s3 _s4 _s5 _s6 _s7 _s8 _s9; do tail -1 data/ev_${T}_$f$x.txt | grep -o '[0-9]* /' | tr -d ' /'; done | paste -sd+ | bc)"; done; done
