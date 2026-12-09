-- Sela Tugas v2.0
-- Issue #16 - Row Level Security and Storage

BEGIN;

-- 1. Keamanan tabel tasks

CREATE POLICY tasks_select_own
ON public.tasks
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY tasks_insert_own
ON public.tasks
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY tasks_update_own
ON public.tasks
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);


-- 2. Keamanan tabel subtasks

CREATE POLICY subtasks_select_own
ON public.subtasks
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY subtasks_insert_own
ON public.subtasks
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY subtasks_update_own
ON public.subtasks
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);


-- 3. Keamanan tabel attachments

CREATE POLICY attachments_select_own
ON public.attachments
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY attachments_insert_own
ON public.attachments
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY attachments_update_own
ON public.attachments
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);


-- 4. Keamanan tabel user_settings

CREATE POLICY settings_select_own
ON public.user_settings
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY settings_insert_own
ON public.user_settings
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY settings_update_own
ON public.user_settings
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);


-- 5. Hak akses database

REVOKE ALL ON TABLE
    public.tasks,
    public.subtasks,
    public.attachments,
    public.user_settings
FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE
    public.tasks,
    public.subtasks,
    public.attachments,
    public.user_settings
TO authenticated;


-- 6. Membuat private storage bucket

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit
)
VALUES (
    'task-attachments',
    'task-attachments',
    false,
    6291456
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 6291456;


-- 7. Keamanan akses file

CREATE POLICY attachments_storage_select
ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'task-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY attachments_storage_insert
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'task-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY attachments_storage_update
ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'task-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'task-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY attachments_storage_delete
ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'task-attachments'
    AND (storage.foldername(name))[1] = auth.uid()::text
);


-- 8. Mengaktifkan Realtime

ALTER PUBLICATION supabase_realtime
ADD TABLE public.tasks;

ALTER PUBLICATION supabase_realtime
ADD TABLE public.subtasks;

ALTER PUBLICATION supabase_realtime
ADD TABLE public.attachments;

ALTER PUBLICATION supabase_realtime
ADD TABLE public.user_settings;

COMMIT;