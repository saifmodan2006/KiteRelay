# Catalyst financial verification

Zoho documents a separate student offer with up to $250 of qualifying usage over six months and application suspension at the limit. It requires no payment method. The general Pay As You Go tier can bill usage beyond its allowance. Generic account credits that require a payment method are outside KiteRelay’s deployment constraints. [Student program](https://catalyst.zoho.com/students/) · [Pay As You Go free tier](https://docs.catalyst.zoho.com/en/deployment-and-billing/billing/free-tier/) · [General credits](https://docs.catalyst.zoho.com/en/deployment-and-billing/billing/avail-250-credit/)

Before creating a deployment or a custom-domain mapping under a zero-spend requirement, verify that the selected organization and production service are covered by active student credits and that service suspends at the limit. Catalyst meters Development and Production against a shared allowance, and Pay As You Go can apply a project minimum. Keep organization-specific balances and billing evidence in private operational records. [Development billing](https://docs.catalyst.zoho.com/en/faq/billing/development-environment-billing/) · [Pay As You Go](https://docs.catalyst.zoho.com/en/deployment-and-billing/billing/pay-as-you-go-model/)

## Simulator usage scenarios

These are gross metered compute estimates, not balance forecasts. They assume 256 MB per instance, 30 days, one five-minute instance window per active visitor, no overlap across visitors and no additional scale-out. Real traffic may share windows or spawn more instances. AppSail bills at $0.0013 per GB-minute under published Pay As You Go pricing and lists 900 GB-minutes of monthly free use shared across the account. The simulator uses zero database and storage API requests per visit. Its assets and solver share the same app. The student offer advertises unmetered bandwidth charges. [Pricing](https://catalyst.zoho.com/free-tier/) · [Instance duration](https://docs.catalyst.zoho.com/en/serverless/help/appsail/appsail-basics/)

| Traffic assumption | AppSail GB-minutes | Gross compute value USD |
| --- | ---: | ---: |
| 10 daily active users | 375 | 0.49 |
| 50 daily active users | 1,875 | 2.44 |
| 100 daily active users | 3,750 | 4.88 |
| 250 one-time judging visits | 312.5 | 0.41 |

The figures exclude any minimum project bill, shared account usage, taxes and future storage or authentication services. The ordinary free tier lists 5,000 NoSQL inserts and updates each, 10,000 consistent reads, and 1 GB of table storage. Data Store has a different allowance. The candidate avoids background workers, keep-alives, polling and third-party routing. Asset caching and response compression reduce repeated transfer.
