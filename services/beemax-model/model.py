"""Small decoder-only research model. It is not a production foundation model."""
from dataclasses import asdict, dataclass
import torch
from torch import nn

VOCAB_SIZE = 258
BOS, EOS = 256, 257

@dataclass(frozen=True)
class ModelConfig:
    context: int = 64
    width: int = 48
    layers: int = 2
    heads: int = 2

class ByteTokenizer:
    version = "utf8-byte-v1"
    def encode(self, text: str) -> list[int]:
        return list(text.encode("utf-8"))
    def decode(self, tokens: list[int]) -> str:
        return bytes(token for token in tokens if 0 <= token < 256).decode("utf-8", errors="replace")

class BEEMAXDecoder(nn.Module):
    def __init__(self, config: ModelConfig):
        super().__init__()
        if not 1 <= config.context <= 1024 or not 4 <= config.width <= 1024 or not 1 <= config.layers <= 24 or not 1 <= config.heads <= 32 or config.width % config.heads:
            raise ValueError("Invalid model dimensions")
        self.config = config
        self.token = nn.Embedding(VOCAB_SIZE, config.width)
        self.position = nn.Embedding(config.context, config.width)
        layer = nn.TransformerEncoderLayer(config.width, config.heads, config.width * 4, dropout=0.0, batch_first=True, norm_first=True, activation="gelu")
        self.blocks = nn.TransformerEncoder(layer, config.layers, enable_nested_tensor=False)
        self.norm = nn.LayerNorm(config.width)
        self.output = nn.Linear(config.width, VOCAB_SIZE)

    def forward(self, tokens: torch.Tensor) -> torch.Tensor:
        n = tokens.shape[1]
        if n < 1 or n > self.config.context: raise ValueError("Invalid context length")
        positions = torch.arange(n, device=tokens.device)
        mask = torch.triu(torch.full((n, n), float("-inf"), device=tokens.device), diagonal=1)
        return self.output(self.norm(self.blocks(self.token(tokens) + self.position(positions), mask=mask)))

    @torch.no_grad()
    def generate(self, prompt: str, max_tokens: int = 64) -> str:
        if not 1 <= max_tokens <= 256: raise ValueError("Invalid generation length")
        self.eval()
        tokeniser = ByteTokenizer()
        tokens = [BOS] + tokeniser.encode(prompt)
        generated: list[int] = []
        for _ in range(max_tokens):
            batch = torch.tensor([tokens[-self.config.context:]], dtype=torch.long)
            next_token = int(self(batch)[0, -1].argmax())
            if next_token == EOS: break
            tokens.append(next_token)
            generated.append(next_token)
        return tokeniser.decode(generated)

def load_checkpoint(path: str) -> tuple[BEEMAXDecoder, dict]:
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    if checkpoint.get("schema") != "beemax-prototype-v1" or checkpoint.get("tokenizer") != ByteTokenizer.version:
        raise ValueError("Unsupported model checkpoint")
    model = BEEMAXDecoder(ModelConfig(**checkpoint["config"]))
    model.load_state_dict(checkpoint["weights"], strict=True)
    model.eval()
    return model, checkpoint["lineage"]

def checkpoint(model: BEEMAXDecoder, lineage: dict) -> dict:
    return {"schema": "beemax-prototype-v1", "tokenizer": ByteTokenizer.version,
            "config": asdict(model.config), "weights": model.state_dict(), "lineage": lineage}
