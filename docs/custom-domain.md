# KiteRelay custom domain

The [default Catalyst Production endpoint](https://kiterelay-demo-50049249740.catalystappsail.in/) serves the synthetic simulator with same-origin API requests. The planned custom hostname is `kiterelay.devbysaif.in`. Domain and certificate provisioning are pending verification of the account's student entitlement and hard spending cap.

## Mapping and HTTPS

1. Confirm free student coverage for the isolated KiteRelay project and Production AppSail. Verify that the default Production endpoint serves the intended release before making DNS changes.
2. In KiteRelay Production, open Cloud Scale, Host & Manage, and Domain Mappings. Choose AppSail and the `kiterelay-demo` service. Follow the India console's exact CNAME instructions and ordering for the hostname and any ownership verification record. Use DNS-only records when the wizard requires direct CNAME verification. Record only the new KiteRelay entries for rollback. [Catalyst AppSail mapping](https://docs.catalyst.zoho.com/en/faq/cloud-scale/map-root-domain/) · [Cloudflare verification](https://developers.cloudflare.com/dns/manage-dns-records/troubleshooting/cname-domain-verification/)
3. Verify DNS on the authoritative nameservers and a public resolver. Request the free Group SSL certificate through the Catalyst-supported process. Where Zoho requires an email to support, obtain the owner's approval before sending it. Zoho documents activation within 48 hours of the request and automatic renewal. Apply the mapping after issuance. [Catalyst domain mapping and SSL](https://docs.catalyst.zoho.com/en/cloud-scale/help/domain-mappings/implementation/)
4. Verify browser-trusted HTTPS and hostname coverage from a signed-out session. Check the homepage, comparison, simulation, replay and health endpoint. Recheck the portfolio root, www host, blog, and email DNS against the private baseline.

## Rollback

If validation fails or the portfolio regresses, disable only the new KiteRelay mapping if it has been enabled. Remove only DNS records created for this mapping after confirming ownership and certificate-renewal requirements. The default Catalyst endpoint, Render fallback and portfolio project are independent. Recheck public DNS and portfolio availability after rollback.
