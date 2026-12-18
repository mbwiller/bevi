# Catalog review for Gather

Owner lane is backend. Use a trusted operator connection to a disposable database for rehearsal. The only client write is a structured submission, with a limit of 20 new suggestions per account per rolling day. Duplicate pending submissions are idempotent. No raw text, destination URL or user coordinates are accepted. Deleting the profile deletes its reports. Keep the private schema outside PostgREST.

## Release and evidence

1. Run `npm run catalog:validate`, `npm run catalog:migration -- --check`, `npm run test:scripts` and the database suite. Review [the dated package evidence](../../data/catalog/retail-codes-20261218.json). Match the flavor, pack and printed digits to the linked product before accepting additions. Each bottle or multipack may have its own code. One drink keeps one ranking history. Leave prior evidence and shipped SQL intact on future additions.
2. Apply `20261218000300_catalog_quality.sql` after the catalog. It creates two private tables, a view and functions, replaces the lookup body and takes a brief metadata lock on the singleton config. It skips inactive or missing seed products and codes already claimed in the existing catalog. Review any difference from 33 packages across 24 products on a clean seed.
3. Check `select count(*),count(distinct bev_id) from private.retail_codes;` and `select (public.get_app_config()).catalog_suggestions_enabled;`. In an authenticated test session, scans of `049000000450`, `0049000000450` and `049000028911` should each find the same Diet Coke. Check an existing legacy scan and a miss too.
4. To pause submissions, set `update public.app_config set catalog_suggestions_enabled=false;`. A stale write fails visibly. For a mistaken approved alias, verify and remove only the specific code and product pair in a transaction. If the lookup change needs reversal, ship a new forward migration restoring the definition from `20261210000300_catalog_barcode_lookup.sql` with `create or replace`. Keep the queue and legacy UPCs intact.

## Triage after each import and before release

```sql
select issue,count(*) from private.catalog_quality_flags group by issue order by issue;
select * from private.catalog_quality_flags order by issue,bev_id,venue_id limit 100;
select id,kind,bev_id,venue_id,code,submitted_at from private.catalog_suggestions
  where reviewed_at is null order by submitted_at limit 100;
select b.category_id,count(*) as active,
  count(*) filter (where private.retail_code(b.upc) is not null
    or exists (select from private.retail_codes r where public.resolve_bev_id(r.bev_id)=b.id)) as covered
  from public.bevs b where b.status='active' group by 1 order by 1;
```

- Inspect possible duplicates side by side. The detector ignores punctuation, whitespace and case within the same category, brand, name and flavor. Never auto-merge or infer package IDs from names. Keep invalid old codes readable pending verification.
- For missing artwork, check the icon job and existing publication workflow. The signal measures whether a path exists, without performing bucket reads or incurring generation charges.
- Check a dated branch menu for missing, future or older than 90 days evidence. Correct the source in venue curation and verify the exact branch after import. A chain preset alone is weak evidence. Confirm closures before hiding a branch.
- The website signal covers malformed and reported links. A person must check the destination and update the curated source before closing a report. The database never makes network requests to user or imported addresses. A syntactically valid site can still be down.

## Decide

In a transaction, replace the placeholder below with the reviewed report ID. Pass true only after checking an independent package label or confirming that the venue correction is already reflected in curation. Use false to dismiss. The operator function runs with the caller's privileges and is unavailable to app accounts.

```sql
begin;
select private.review_catalog_suggestion('<report-id>'::uuid,true);
select decision,reviewed_at from private.catalog_suggestions where id='<report-id>'::uuid;
-- Choose commit after verifying the result. Otherwise roll back.
rollback;
```

Only barcode approval writes an alias. It takes the same per-code lock as creation, resolves merges and rejects a conflicting assignment. Resolve the conflict by checking the package before retrying. A report alone never changes the catalog, venue status or menu.
