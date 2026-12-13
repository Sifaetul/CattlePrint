"""Use isolated local test settings before the API modules are imported."""

import os

os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./.cattleprint-test.db"
os.environ["API_ACCESS_TOKEN"] = "cattleprint-test-only-token-0123456789abcdef"
os.environ["DEBUG"] = "false"
os.environ["MODEL_WEIGHTS_PATH"] = "./tests/no-model-is-configured.pt"
