# Catalyst financial verification

Zoho documents a separate student offer with up to $250 of qualifying usage over six months and application suspension at the limit. It requires no payment method. The general Pay As You Go tier can bill usage beyond its allowance. Generic account credits that require a payment method are outside KiteRelay’s deployment constraints. [Student program](https://catalyst.zoho.com/students/) · [Pay As You Go free tier](https://docs.catalyst.zoho.com/en/deployment-and-billing/billing/free-tier/) · [General credits](https://docs.catalyst.zoho.com/en/deployment-and-billing/billing/avail-250-credit/)

On 20 December 2026 the signed-in Catalyst India console showed Pay As You Go, $7.5634 in current December net usage for the existing organization and an $11.6535 forecast. Its budget screen offered email alerts. Student enrollment for this organization, available student credits, expiration, payment status, AppSail availability and production coverage could not be verified. No Catalyst resources or billing settings were changed. KiteRelay added ₹0 in cloud spend.

## Simulator usage scenarios

These are gross metered compute estimates, not balance forecasts. They assume 256 MB per instance, 30 days, one five-minute instance window per active visitor, no overlap across visitors and no additional scale-out. Real traffic may share windows or spawn more instances. AppSail bills at $0.0013 per GB-minute under published Pay As You Go pricing and lists 900 GB-minutes of monthly free use shared across the account. The simulator uses zero database and storage API requests per visit. Its assets and solver share the same app. The student offer advertises unmetered bandwidth charges. [Pricing](https://catalyst.zoho.com/free-tier/) · [Instance duration](https://docs.catalyst.zoho.com/en/serverless/help/appsail/appsail-basics/)

| Traffic assumption | AppSail GB-minutes | Gross compute value USD |
| --- | ---: | ---: |
| 10 daily active users | 375 | 0.49 |
| 50 daily active users | 1,875 | 2.44 |
| 100 daily active users | 3,750 | 4.88 |
| 250 one-time judging visits | 312.5 | 0.41 |

The figures exclude any minimum project bill, shared account usage, taxes and future storage or authentication services. The ordinary free tier lists 5,000 NoSQL inserts and updates each, 10,000 consistent reads, and 1 GB of table storage. Data Store has a different allowance. The candidate avoids background workers, keep-alives, polling and third-party routing. Asset caching and response compression reduce repeated transfer.
