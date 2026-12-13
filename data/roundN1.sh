cd /home/user/neuro
# AID 1 Normal free, раунд 1 (ACCUM=32: окно 1024 и 68 слоёв не помещаются в память кусками по 8): выращена из 71p (38 -> 68 слоёв, окно 512 -> 1024, 123.9 млн).
# Учитель 71n (KL только там, где учитель прав). Новое: словарь (DICT_N), казахские пары, игры с интерфейсом (GAME_N),
# факты из Википедии (WIKI_N), разнообразные вопросы (VARIETY, PARA_P), советы и быт.
IN=${IN:-data/model_normal0.pt} STEPS=${STEPS:-600}
STEPS=$STEPS TR_BIG=1 TR_N=200000 DICT_N=300000 GAME_N=150000 WIKI_N=200000 ACCUM=32 TEACHER=data/model_ft71n.pt KD_W=1.0 KD_GATE=1 VARIETY=1 HELP_P=0.2 LIFE_P=0.15 \
THREADS=4 LR=${LR:-6e-5} CODE_N=200000 PARA_P=0.3 bash data/pipeline71.sh $IN data/model_normal1.pt
