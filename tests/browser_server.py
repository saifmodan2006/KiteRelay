import os
import tempfile
import threading
import uuid
from pathlib import Path

import uvicorn

from api import accounts, store
from tools.mobile import serve

tmp = tempfile.TemporaryDirectory()
accounts.accounts = Path(tmp.name) / "accounts.json"
accounts.provision(
    accounts.accounts, {name: os.environ["KR_TEST_PASSWORD"] for name in accounts.roles}
)

store.table = "BrowserTest" + uuid.uuid4().hex
store.init()
try:
    threading.Thread(
        target=serve,
        args=(os.getenv("KR_MOBILE_CIDR", "127.0.0.1/32"), True),
        daemon=True,
    ).start()
    uvicorn.run("api.main:app", port=8045)
finally:
    store.db.delete_table(TableName=store.table)
    tmp.cleanup()
