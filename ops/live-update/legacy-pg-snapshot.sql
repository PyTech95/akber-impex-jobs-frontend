-- Produces one private JSON document for migrate-legacy-admins.py on stdin.
-- Execute with psql -X -qAt -v ON_ERROR_STOP=1. Never log the raw result.
WITH default_settings(key, value) AS (VALUES
    ('name','AKBER IMPEX'), ('city','Москва, Россия'), ('contact_email',''),
    ('contact_phone',''), ('website_url',''), ('privacy_email','')
), counts AS (
    SELECT json_build_object(
        'other_users', (SELECT count(*) FROM public.users WHERE role IS DISTINCT FROM 'admin'),
        'inactive_admins', (SELECT count(*) FROM public.users WHERE role='admin' AND active IS DISTINCT FROM TRUE),
        'candidates',(SELECT count(*) FROM public.candidates),
        'jobs',(SELECT count(*) FROM public.jobs),
        'applications',(SELECT count(*) FROM public.applications),
        'files',(SELECT count(*) FROM public.stored_files),
        'enquiries',(SELECT count(*) FROM public.enquiries),
        'custom_settings',(SELECT count(*) FROM public.settings s WHERE
            s.key NOT IN ('schema_version','bootstrap_lock') AND NOT EXISTS (
                SELECT 1 FROM default_settings d WHERE d.key=s.key AND d.value=s.value)),
        'other_audit',(SELECT count(*) FROM public.audit_events WHERE action NOT IN
            ('admin.setup','admin.login','admin.password_changed')),
        'unrecognized_tables',(SELECT count(*) FROM information_schema.tables WHERE table_schema='public'
            AND table_name NOT IN ('users','auth_sessions','candidates','stored_files','jobs','applications',
                'enquiries','settings','audit_events','rate_buckets')),
        'archived_admin_audit',(SELECT count(*) FROM public.audit_events WHERE action IN
            ('admin.setup','admin.login','admin.password_changed')),
        'archived_sessions',(SELECT count(*) FROM public.auth_sessions),
        'archived_rate_buckets',(SELECT count(*) FROM public.rate_buckets)
    ) AS data
)
SELECT json_build_object(
    'format','akber-legacy-admins-v1','database',current_database(),
    'schema',(SELECT value FROM public.settings WHERE key='schema_version'),
    'counts',counts.data,
    'admins',COALESCE((SELECT json_agg(json_build_object(
        'id',id,'name',name,'email',email,'hash',password_hash,'created_at',created_at
    ) ORDER BY id) FROM public.users WHERE role='admin' AND active IS TRUE),'[]'::json)
) FROM counts;
