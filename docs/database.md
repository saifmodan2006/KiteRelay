# Persistence and consistency

## DynamoDB Local and Lambda

The current table uses a string `pk`. `board` holds the bounded board and numerical revision. UUID keys hold immutable request digests and results. A 64-position replay ring holds redacted frames. A conditional write initializes the board idempotently. Each validated command atomically commits the next board revision, its frame and a unique receipt. On conflicting updates the server rereads the receipt and rejects stale human decisions. A retry with the same UUID and a different payload is rejected. See [engineering details](engineering.md) and [tests](testing.md).

[Database PR #1](https://github.com/saifmodan2006/KiteRelay/pull/1) proposes separate DynamoDB records and migration of legacy boards. A three-way merge against the local geospatial branch conflicts in the command route, storage implementation and engineering notes. Its migrations and transaction tests would need to be reconciled with current authorization, replay, volunteer assignment checks and GPS overlays before adoption. This branch uses the existing layout.

## Catalyst storage evaluation

- Catalyst NoSQL supports partition keys, consistent reads, conditional updates and a 400 KB item limit. It reports condition mismatches in the response body. Request timeout leaves the outcome uncertain, so a consistent reread is needed. Transactions across items are unavailable. [NoSQL data limits](https://docs.catalyst.zoho.com/en/cloud-scale/help/nosql/working-with-data/add-manage-data/) · [Conditional updates](https://docs.catalyst.zoho.com/en/faq/cloud-scale/nosql-conditional-update-returns-200/)
- Data Store documents unique constraints and conditional ZCQL updates. Its published CRUD contract does not establish the multi-record transaction needed to commit a board revision with a receipt and replay event. [ZCQL update](https://docs.catalyst.zoho.com/en/cloud-scale/help/zcql/update/) · [Data Store](https://docs.catalyst.zoho.com/en/cloud-scale/help/data-store/introduction/)
- A candidate NoSQL design stores one bounded synthetic workspace per partition key. Board, current revision, replay and retained receipts must be written together in one conditional update, with space checked before commit. Receipt retention and workspace expiry need a policy that cannot reapply an accepted offline retry. Durable sessions and GPS consent require their own authorization, TTL and ordering model. Verify item bootstrap, database permissions, concurrent claims, capacity races, lost replies and restart/redeploy persistence on the actual service before enabling writes.

The Catalyst candidate exposes simulations only and makes zero database calls. It does not use ephemeral files to store rescue data.
