from abc import ABC, abstractmethod
from typing import List, Dict, Any

class BaseLLMAdapter(ABC):
    @abstractmethod
    def generate_grounded_response(self, prompt: str, context: str) -> str:
        pass
