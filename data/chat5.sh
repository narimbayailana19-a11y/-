cd /home/user/neuro
# разговор на 5 зёрнах: старая Easy free, 71n (сайт), 71o
export TOK=data/tokenizer3.json MAX_NEW=200 THREADS=1
for M in model_ft52ln.pt model_ft71n.pt model_ft71o.pt; do T=$(basename $M .pt)
  ( for s in 1 2 3 4; do SEED=$s MODEL=$M python3 eval_chat.py > data/ev_${T}_chat_s$s.txt 2>&1; done ) &
done; wait
for T in model_ft52ln model_ft71n model_ft71o; do echo "$T chat x5: $(for x in "" _s1 _s2 _s3 _s4; do tail -1 data/ev_${T}_chat$x.txt | grep -o '[0-9]* /' | tr -d ' /'; done | paste -sd+ | bc)"; done
