cd /home/user/neuro
# раунд 4: больше разных формулировок (VARIETY: variety.py) + перефразирование, от смеси 71d; потом все экзамены
VARIETY=1 THREADS=3 STEPS=${STEPS:-600} LR=${LR:-5e-5} CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh ${IN:-data/model_ft71d.pt} data/model_ft71e.pt || exit 1
export TOK=data/tokenizer3.json MAX_NEW=200 MAX_NEW_LONG=340 PATH=/opt/node22/bin:$PATH THREADS=1
M=model_ft71e.pt; T=model_ft71e
( for m in $M model_ft71d.pt model_ft52ln.pt; do t=$(basename $m .pt); MODEL=$m python3 eval_para2.py > data/ev_${t}_para2.txt 2>&1; done
  MODEL=$M python3 eval_para.py > data/ev_${T}_para.txt 2>&1; MODEL=$M SET=2 python3 eval_code.py > data/ev_${T}_code_s2.txt 2>&1 ) &
( for s in 1 2 3 4; do SEED=$s MODEL=$M python3 eval_life.py > data/ev_${T}_life_s$s.txt 2>&1; done ) &
THREADS=2 bash data/evals71.sh $M $T > data/evals71e_out.txt 2>&1
wait
echo "life x5: $( (tail -1 data/ev_${T}_life.txt; for s in 1 2 3 4; do tail -1 data/ev_${T}_life_s$s.txt; done) | grep -o 'ВСЕГО: [0-9]*' | grep -o '[0-9]*' | paste -sd+ | bc)" >> data/evals71e_out.txt
for t in $T model_ft71d model_ft52ln; do echo "para2 $t: $(tail -1 data/ev_${t}_para2.txt)" >> data/evals71e_out.txt; done
echo "para: $(tail -1 data/ev_${T}_para.txt)  code2: $(tail -1 data/ev_${T}_code_s2.txt)" >> data/evals71e_out.txt
echo "== РАУНД 71e ГОТОВ $(date +%T)" >> data/evals71e_out.txt
