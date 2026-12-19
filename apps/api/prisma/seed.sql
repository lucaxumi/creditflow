-- Demo fixtures only. The bootstrap identity is inactive and cannot authenticate.
-- Idempotent catalog seed: no real emails, passwords or customer information.
BEGIN;
INSERT INTO users(id,email,password_hash,role,is_active) VALUES
 ('10000000-0000-4000-8000-000000000001','catalog-admin@creditflow.invalid','DISABLED_SYNTHETIC_FIXTURE','ADMIN',false)
ON CONFLICT (id) DO NOTHING;
INSERT INTO rule_versions(id,version_no,formula_version,sla_hours,published_by) VALUES
 ('20000000-0000-4000-8000-000000000001',1,'fixed-payment-v1',48,'10000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;
INSERT INTO credit_products(id,code,name) VALUES
 ('30000000-0000-4000-8000-000000000001','DEMO-COP','Crédito ficticio COP')
ON CONFLICT (id) DO NOTHING;
INSERT INTO product_versions(id,product_id,rule_version_id,version_no,min_amount,max_amount,min_term_months,max_term_months,annual_effective_rate,created_by) VALUES
 ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',1,500000,20000000,6,36,0.18,'10000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;
INSERT INTO document_requirements(id,product_version_id,code,label,required)
SELECT '50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','DEMO-PROOF','Soporte ficticio de ingresos',true
WHERE NOT EXISTS (SELECT 1 FROM document_requirements WHERE id='50000000-0000-4000-8000-000000000001');
UPDATE product_versions SET published_at=CURRENT_TIMESTAMP
WHERE id='40000000-0000-4000-8000-000000000001' AND published_at IS NULL;
COMMIT;
