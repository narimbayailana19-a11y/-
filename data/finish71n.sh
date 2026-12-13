cd /home/user/neuro
export TOK=data/tokenizer3.json MAX_NEW=200 MAX_NEW_LONG=340 THREADS=1 PATH=/opt/node22/bin:$PATH
M=model_ft71n.pt; T=model_ft71n
( for s in 4 5 6 7 8 9; do SEED=$s MODEL=$M python3 eval_help.py > data/ev_${T}_help_s$s.txt 2>&1; done ) &
( for s in 4 5 6 7 8 9; do SEED=$s python3 eval_cross.py $M 6 > data/ev_${T}_cross_s$s.txt 2>&1; done ) &
( SEED=4 python3 eval_memory.py $M 10 > data/ev_${T}_mem_s4.txt 2>&1; MODEL=$M python3 eval_len.py > data/ev_${T}_len.txt 2>&1 ) &
( MODEL=$M python3 eval_code.py > data/ev_${T}_code.txt 2>&1 ) &
wait
for f in help cross mem; do echo "$f x5: $(for x in "" _s1 _s2 _s3 _s4; do tail -1 data/ev_${T}_$f$x.txt | grep -o '[0-9]* /' | tr -d ' /'; done | paste -sd+ | bc)"; done
for f in help cross; do echo "$f x10: $(for x in "" _s1 _s2 _s3 _s4 _s5 _s6 _s7 _s8 _s9; do tail -1 data/ev_${T}_$f$x.txt | grep -o '[0-9]* /' | tr -d ' /'; done | paste -sd+ | bc)"; done
echo "code: $(tail -1 data/ev_${T}_code.txt)  len: $(grep -h 'ВСЕГО' data/ev_${T}_len.txt | tail -1)"
