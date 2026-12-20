import os
import tempfile
import uuid
from pathlib import Path

import uvicorn

from api import accounts, store

tmp = tempfile.TemporaryDirectory()
accounts.accounts = Path(tmp.name) / "accounts.json"
accounts.provision(
    accounts.accounts, {name: os.environ["KR_TEST_PASSWORD"] for name in accounts.roles}
)

store.table = "BrowserTest" + uuid.uuid4().hex
store.init()
try:
    uvicorn.run("api.main:app", port=8045)
finally:
    store.db.delete_table(TableName=store.table)
    tmp.cleanup()
