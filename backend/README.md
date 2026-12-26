# Market database migrations
These are the existing historical SQL scripts, retained byte-for-byte at their original paths. They apply to the **Market** database; never run them against the separate Controller/SalesSathi database.

## Bootstrap order (fresh disposable sample database only)
1. `schema.sql`
2. `seed-0.sql` through `seed-9.sql` in numerical order (sample rows; fresh lab only)
3. `public_catalog.sql`
4. `account_auth.sql`
5. `account_checkout.sql`
6. `account_chat.sql`
7. `customer_ai_chat.sql`
8. `customer_ai_timer.sql`
9. `phase1_fulfillment.sql`
10. `phase2_variants.sql`
11. `phase2_engagement.sql`
12. `phase2_addresses.sql`
13. `phase2_coupons.sql`
14. `chat_order_drafts.sql`
15. `controller_agent_order_guard.sql`
16. `controller_ai_instructions.sql`
17. `controller_inbox.sql`
18. `controller_notifications.sql`
19. `controller_bulk_catalog.sql`
20. `controller_finance.sql`
21. `controller_staff.sql`
22. `controller_backup.sql`
23. `controller_ai_usage.sql`
24. `controller_connector_identity.sql`

Existing installations must reconcile applied history before any upgrade. Do not blindly rerun seeds or historical migrations, and do not use this list as a production migration runner. Some scripts contain security grants/function replacements or data cleanup. Review dependency order, verified project identity, backup and test plans; coordinate frontend/Controller release when RPCs change. This source organization change does not require applying any of these scripts anew.
