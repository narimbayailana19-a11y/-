cd /home/user/neuro
# смесь 71k: 71h*0.5+71j*0.5: все экзамены, быт на пяти зёрнах, вопросы своими словами (оба), код набор 2
export TOK=data/tokenizer3.json MAX_NEW=200 MAX_NEW_LONG=340 PATH=/opt/node22/bin:$PATH THREADS=1
M=model_ft71k.pt; T=model_ft71k
( MODEL=$M python3 eval_para2.py > data/ev_${T}_para2.txt 2>&1; MODEL=$M python3 eval_para.py > data/ev_${T}_para.txt 2>&1; MODEL=$M SET=2 python3 eval_code.py > data/ev_${T}_code_s2.txt 2>&1 ) &
( for s in 1 2 3 4; do SEED=$s MODEL=$M python3 eval_life.py > data/ev_${T}_life_s$s.txt 2>&1; done ) &
THREADS=2 bash data/evals71.sh $M $T > data/evals71k_out.txt 2>&1
wait
echo "life x5: $( (tail -1 data/ev_${T}_life.txt; for s in 1 2 3 4; do tail -1 data/ev_${T}_life_s$s.txt; done) | grep -o 'ВСЕГО: [0-9]*' | grep -o '[0-9]*' | paste -sd+ | bc)" >> data/evals71k_out.txt
echo "para2: $(tail -1 data/ev_${T}_para2.txt)  para: $(tail -1 data/ev_${T}_para.txt)  code2: $(tail -1 data/ev_${T}_code_s2.txt)" >> data/evals71k_out.txt
echo "== РАУНД 71k ГОТОВ $(date +%T)" >> data/evals71k_out.txt
