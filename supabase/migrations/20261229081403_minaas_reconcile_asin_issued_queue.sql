CREATE OR REPLACE FUNCTION oem_internal.minaas_reconcile_asins() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
DECLARE n integer;
BEGIN
 IF NOT pg_catalog.pg_try_advisory_xact_lock(681227194) THEN RETURN 0; END IF;
 WITH direct AS (
 SELECT j.id AS source_job_id,j.account_code,j.our_sku,j.asin,
 coalesce(nullif(j.title,''),j.our_sku) AS title,
 CASE WHEN j.source_data->>'product_type'='set' THEN 'set' WHEN j.source_data->>'product_type'='variation' THEN 'variation' ELSE 'single' END AS product_type,
 nullif(j.source_data#>>'{fields,バリエーション親SKU}','') AS parent_sku,
 j.source_data->'fields' AS f,
 CASE WHEN j.source_data->>'product_type'='set' AND jsonb_typeof(j.source_data->'components')='array' THEN j.source_data->'components' ELSE '[]'::jsonb END AS components,
 0 AS priority
 FROM public.listing_jobs j
 WHERE j.account_code IN ('HAPPYSUGAR','Akaaka','SunnyGlow') AND btrim(coalesce(j.our_sku,''))<>'' AND j.asin ~ '^[A-Z0-9]{10}$'
), variants AS (
 SELECT j.id AS source_job_id,j.account_code,c.v->>'ourSku' AS our_sku,
 coalesce(a.v #>> '{}', l.asin) AS asin,
 coalesce(nullif(c.v#>>'{body,attributes,item_name,0,value}',''),c.v->>'ourSku') AS title,
 CASE WHEN nullif(c.v->>'setKey','') IS NOT NULL AND jsonb_typeof(c.v->'components')='array' THEN 'set' ELSE 'variation' END AS product_type,
 j.checkpoint#>>'{node_variation,items,0,sku}' AS parent_sku,
 '{}'::jsonb AS f,
 CASE WHEN nullif(c.v->>'setKey','') IS NOT NULL AND jsonb_typeof(c.v->'components')='array' THEN c.v->'components' ELSE '[]'::jsonb END AS components,
 1 AS priority
 FROM public.listing_jobs j
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(j.checkpoint#>'{node_variation,items}')='array' THEN j.checkpoint#>'{node_variation,items}' ELSE '[]'::jsonb END) WITH ORDINALITY c(v,n)
 LEFT JOIN LATERAL (SELECT x.v FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.checkpoint->'node_variation_asins')='array' THEN j.checkpoint->'node_variation_asins' ELSE '[]'::jsonb END) WITH ORDINALITY x(v,n) WHERE x.n=c.n-1 AND jsonb_array_length(CASE WHEN jsonb_typeof(j.checkpoint->'node_variation_asins')='array' THEN j.checkpoint->'node_variation_asins' ELSE '[]'::jsonb END)=jsonb_array_length(CASE WHEN jsonb_typeof(j.checkpoint#>'{node_variation,items}')='array' THEN j.checkpoint#>'{node_variation,items}' ELSE '[]'::jsonb END)-1 AND x.v #>> '{}' ~ '^[A-Z0-9]{10}$') a ON true
 LEFT JOIN LATERAL (SELECT min(ml.asin) AS asin FROM public.oem_amazon_listings ml WHERE ml.account_code=j.account_code AND ml.our_sku=c.v->>'ourSku' AND ml.amazon_sku=c.v->>'sku' AND ml.parentage='child' AND ml.active AND ml.asin ~ '^[A-Z0-9]{10}$' HAVING count(DISTINCT ml.asin)=1) l ON true
 WHERE j.account_code IN ('HAPPYSUGAR','Akaaka','SunnyGlow') AND j.source_data->>'product_type'='variation' AND c.n>1 AND c.v#>>'{body,attributes,parentage_level,0,value}'='child' AND btrim(coalesce(c.v->>'ourSku',''))<>'' AND (a.v IS NOT NULL OR l.asin IS NOT NULL) AND (a.v IS NULL OR l.asin IS NULL OR a.v#>>'{}'=l.asin)
), candidates AS (
 SELECT DISTINCT ON (account_code,our_sku,asin) * FROM (SELECT * FROM direct UNION ALL SELECT * FROM variants) s
 WHERE asin ~ '^[A-Z0-9]{10}$' AND NOT EXISTS (SELECT 1 FROM public.oem_amazon_listings l WHERE l.account_code=s.account_code AND l.our_sku=s.our_sku AND l.asin=s.asin AND (l.parentage='parent' OR l.master_retirement_hold IS TRUE OR coalesce(l.retirement_status,'normal')<>'normal'))
 ORDER BY account_code,our_sku,asin,priority,source_job_id
), pending AS (
 SELECT c.*, (SELECT l.main_image_url FROM public.oem_amazon_listings l WHERE l.account_code=c.account_code AND l.our_sku=c.our_sku AND l.asin=c.asin AND l.main_image_url LIKE 'https://%' LIMIT 1) AS image_url
 FROM candidates c WHERE NOT EXISTS (SELECT 1 FROM public.minaas_tasks t WHERE t.account_code=c.account_code AND t.our_sku=c.our_sku AND t.asin=c.asin)
)
 INSERT INTO public.minaas_tasks(id,account_code,our_sku,asin,title,product_type,parent_sku,source_job_id,image_url,supplier_url,option_text,note,status,unit_fee,components,color_text,size_text,quantity_text)
 SELECT 'MINA:'||account_code||':'||our_sku||':'||asin,account_code,our_sku,asin,title,product_type,parent_sku,source_job_id,image_url,
 CASE WHEN f->>'仕入先URL①' ~* '^https://([a-z0-9-]+\.)*rakumart\.com([/?#]|$)' THEN f->>'仕入先URL①' END,
 nullif(f->>'オプション',''),nullif(f->>'ラクマート備考',''),'要確認',10,components,
 nullif(f->>'色(1688表記)',''),nullif(f->>'サイズ(1688表記)',''),nullif(f->>'構成数量','')
 FROM pending
 ON CONFLICT(id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END
$fn$;
REVOKE ALL ON FUNCTION oem_internal.minaas_reconcile_asins() FROM PUBLIC,anon,authenticated;
SELECT cron.schedule('oem-minaas-asin-queue-reconcile','* * * * *','SELECT oem_internal.minaas_reconcile_asins()');
