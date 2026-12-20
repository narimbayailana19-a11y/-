import os
"""
Шаг 3. Нейросеть — трансформер в стиле GPT, собранный вручную из простых слоёв.

PyTorch здесь используется только как «калькулятор матриц» с автоматическим
вычислением градиентов. Архитектура (внимание, MLP, нормализация, генерация)
написана целиком в этом файле — никаких готовых моделей или чужих весов.
"""
import math

import torch
import torch.nn as nn
import torch.nn.functional as F


class Config:
    def __init__(self, **kw):
        self.vocab_size = 4096
        self.ctx = 128  # сколько токенов модель видит одновременно
        self.d = 256  # размер внутреннего вектора
        self.n_layers = 6
        self.n_heads = 8
        self.dropout = 0.0
        self.__dict__.update(kw)


class RMSNorm(nn.Module):
    """Нормализация: делим вектор на его среднеквадратичную длину."""

    def __init__(self, d, eps=1e-5):
        super().__init__()
        self.w = nn.Parameter(torch.ones(d))
        self.eps = eps

    def forward(self, x):
        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w


SDPA = os.environ.get("SDPA", "1") == "1"


class SelfAttention(nn.Module):
    """Механизм внимания: каждый токен «смотрит» на предыдущие и берёт из них информацию."""

    def __init__(self, c):
        super().__init__()
        self.h = c.n_heads
        self.hd = c.d // c.n_heads
        self.qkv = nn.Linear(c.d, 3 * c.d, bias=False)
        self.proj = nn.Linear(c.d, c.d, bias=False)
        mask = torch.tril(torch.ones(c.ctx, c.ctx, dtype=torch.bool))
        self.register_buffer("mask", mask, persistent=False)

    def forward(self, x):
        B, T, D = x.shape
        q, k, v = self.qkv(x).split(D, dim=2)
        # [B, T, D] -> [B, heads, T, head_dim]
        q = q.view(B, T, self.h, self.hd).transpose(1, 2)
        k = k.view(B, T, self.h, self.hd).transpose(1, 2)
        v = v.view(B, T, self.h, self.hd).transpose(1, 2)
        if SDPA:   # то же самое внимание, но без хранения матрицы T×T целиком (меньше памяти при обучении)
            y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        else:
            # насколько каждый токен «похож» на каждый предыдущий
            att = (q @ k.transpose(-2, -1)) / math.sqrt(self.hd)
            # запрещаем смотреть в будущее
            att = att.masked_fill(~self.mask[:T, :T], float("-inf"))
            att = torch.softmax(att, dim=-1)
            y = att @ v
        y = y.transpose(1, 2).contiguous().view(B, T, D)
        return self.proj(y)


class MLP(nn.Module):
    """Двухслойная сеть: расширяем вектор в 4 раза, нелинейность GELU, сжимаем обратно."""

    def __init__(self, c):
        super().__init__()
        self.up = nn.Linear(c.d, 4 * c.d, bias=False)
        self.down = nn.Linear(4 * c.d, c.d, bias=False)

    def forward(self, x):
        return self.down(F.gelu(self.up(x), approximate="tanh"))


class Block(nn.Module):
    def __init__(self, c):
        super().__init__()
        self.n1 = RMSNorm(c.d)
        self.att = SelfAttention(c)
        self.n2 = RMSNorm(c.d)
        self.mlp = MLP(c)
        self.drop = nn.Dropout(c.dropout)

    def forward(self, x):
        x = x + self.drop(self.att(self.n1(x)))
        x = x + self.drop(self.mlp(self.n2(x)))
        return x


class GPT(nn.Module):
    def __init__(self, c: Config):
        super().__init__()
        self.c = c
        self.tok_emb = nn.Embedding(c.vocab_size, c.d)  # токен -> вектор
        self.pos_emb = nn.Embedding(c.ctx, c.d)  # позиция -> вектор
        self.blocks = nn.ModuleList([Block(c) for _ in range(c.n_layers)])
        self.norm = RMSNorm(c.d)
        self.apply(self._init)
        # выходной слой масштабируем для стабильности глубоких сетей
        for n, p in self.named_parameters():
            if n.endswith("proj.weight") or n.endswith("down.weight"):
                nn.init.normal_(p, 0.0, 0.02 / math.sqrt(2 * c.n_layers))

    @staticmethod
    def _init(m):
        if isinstance(m, (nn.Linear, nn.Embedding)):
            nn.init.normal_(m.weight, 0.0, 0.02)

    def n_params(self):
        return sum(p.numel() for p in self.parameters())

    def forward(self, idx, targets=None):
        B, T = idx.shape
        pos = torch.arange(T, device=idx.device)
        x = self.tok_emb(idx) + self.pos_emb(pos)
        for b in self.blocks:
            x = b(x)
        x = self.norm(x)
        # вероятности следующего токена; матрица выхода = матрица входных эмбеддингов
        logits = x @ self.tok_emb.weight.T
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1), ignore_index=-1)
        return logits, loss

    @torch.no_grad()
    def generate(self, ids, max_new=60, temperature=0.8, top_k=40, top_p=0.9,
                 rep_penalty=1.15, stop_ids=(), ban_ids=()):
        """Генерация по одному токену: предсказали -> выбрали -> добавили -> повторили."""
        self.eval()
        ids = list(ids)
        out = []
        for _ in range(max_new):
            ctx = torch.tensor([ids[-self.c.ctx:]])
            logits, _ = self(ctx)
            logits = logits[0, -1].clone()
            if len(ban_ids):
                logits[list(ban_ids)] = float("-inf")
            # штраф за повторы — чтобы не зацикливалась
            for t in set(out):
                logits[t] = logits[t] / rep_penalty if logits[t] > 0 else logits[t] * rep_penalty
            logits = logits / max(temperature, 1e-5)
            if top_k:
                v, _ = torch.topk(logits, top_k)
                logits[logits < v[-1]] = float("-inf")
            probs = torch.softmax(logits, -1)
            if top_p < 1.0:
                sp, si = torch.sort(probs, descending=True)
                cum = torch.cumsum(sp, 0)
                sp[cum - sp > top_p] = 0
                probs = torch.zeros_like(probs).scatter_(0, si, sp)
                probs /= probs.sum()
            nxt = int(torch.multinomial(probs, 1))
            if nxt in stop_ids:
                break
            ids.append(nxt)
            out.append(nxt)
        return out
