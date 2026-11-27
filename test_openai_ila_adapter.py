import os
import sys
from pathlib import Path

from dotenv import load_dotenv


PROJECT_ROOT = Path(__file__).resolve().parent
LAMBDA_DIR = PROJECT_ROOT / "lambda-functions" / "analysis-lambda"

load_dotenv(PROJECT_ROOT / ".env")

sys.path.insert(0, str(LAMBDA_DIR))

from openai_moderation_client import call_openai_moderation


print("API key loaded:", bool(os.getenv("OPENAI_API_KEY")))

result = call_openai_moderation(
    "Hello, this is a normal test message."
)

print(result)