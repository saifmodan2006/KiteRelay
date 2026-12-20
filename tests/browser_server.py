import uuid

import uvicorn

from api import store

store.table = "BrowserTest" + uuid.uuid4().hex
store.init()
try:
    uvicorn.run("api.main:app", port=8045)
finally:
    store.db.delete_table(TableName=store.table)
