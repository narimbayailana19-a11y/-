cd /home/user/neuro
# Normal free, раунд 1b: словарь. Короткие примеры считаются быстро, поэтому порция больше (BATCH=96), а в «знаниях»
# ~80% — перевод слов; остального меньше, чем обычно. Учитель 71n (KL там, где он прав). От шага 200 раунда N1.
STEPS=${STEPS:-500} BATCH=96 TR_BIG=1 DICT_N=1200000 TR_N=100000 GAME_N=20000 WIKI_N=60000 MATH_N=50000 MEMORY_N=40000 LONG_N=60000 CROSS_N=40000 \
ACCUM=48 TEACHER=data/model_ft71n.pt KD_W=1.0 KD_GATE=1 VARIETY=1 HELP_P=0.2 LIFE_P=0.15 THREADS=4 LR=${LR:-6e-5} CODE_N=20000 PARA_P=0.3 \
  bash data/pipeline71.sh ${IN:-data/model_normal1a.pt} data/model_normal1b.pt
