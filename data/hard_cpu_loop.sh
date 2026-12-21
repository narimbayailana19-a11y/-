# пока нет файла data/hard_cpu.stop — учим кусок за куском
cd /home/user/neuro
while pgrep -f hard_pretrain.py >/dev/null; do sleep 30; done
while [ ! -f data/hard_cpu.stop ]; do
  echo "=== $(date) новый кусок" >> data/hard_cpu_log.txt
  cp -f data/model_hard_cpu.pt data/model_hard_cpu_prev.pt 2>/dev/null
  bash data/hard_cpu.sh
  sleep 5
done
