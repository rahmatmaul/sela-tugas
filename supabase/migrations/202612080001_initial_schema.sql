-- Sela Tugas v2.0
-- Issue #16 - Initial Database Schema
-- Core: Tasks, Subtasks, Attachments, User Settings

BEGIN;

-- 1. Tabel tugas utama
CREATE TABLE public.tasks (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,

    title TEXT NOT NULL
        CHECK (char_length(btrim(title)) BETWEEN 1 AND 140),

    course TEXT NOT NULL DEFAULT ''
        CHECK (char_length(course) <= 100),

    description TEXT NOT NULL DEFAULT ''
        CHECK (char_length(description) <= 5000),

    due_date DATE,
    due_time TIME(0),

    priority TEXT NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high')),

    status TEXT NOT NULL DEFAULT 'inbox'
        CHECK (status IN ('inbox', 'active', 'done')),

    estimated_minutes INTEGER NOT NULL DEFAULT 25
        CHECK (estimated_minutes BETWEEN 5 AND 1440),

    snoozed_until TIMESTAMPTZ,

    version INTEGER NOT NULL DEFAULT 1
        CHECK (version >= 1),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,

    UNIQUE (id, user_id),

    CHECK (status = 'inbox' OR due_date IS NOT NULL)
);

-- 2. Tabel sub-tugas
CREATE TABLE public.subtasks (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,

    title TEXT NOT NULL
        CHECK (char_length(btrim(title)) BETWEEN 1 AND 140),

    estimated_minutes INTEGER NOT NULL DEFAULT 20
        CHECK (estimated_minutes BETWEEN 5 AND 480),

    done BOOLEAN NOT NULL DEFAULT false,

    position INTEGER NOT NULL DEFAULT 0
        CHECK (position >= 0),

    version INTEGER NOT NULL DEFAULT 1
        CHECK (version >= 1),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,

    FOREIGN KEY (task_id, user_id)
        REFERENCES public.tasks(id, user_id)
        ON DELETE CASCADE
);

-- 3. Tabel lampiran
CREATE TABLE public.attachments (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,

    name TEXT NOT NULL
        CHECK (char_length(btrim(name)) BETWEEN 1 AND 255),

    mime_type TEXT NOT NULL
        CHECK (char_length(mime_type) >= 1),

    size_bytes INTEGER NOT NULL
        CHECK (size_bytes BETWEEN 1 AND 6291456),

    storage_path TEXT NOT NULL UNIQUE,

    version INTEGER NOT NULL DEFAULT 1
        CHECK (version >= 1),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,

    FOREIGN KEY (task_id, user_id)
        REFERENCES public.tasks(id, user_id)
        ON DELETE CASCADE
);

-- 4. Tabel pengaturan pengguna
CREATE TABLE public.user_settings (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,

    reminder_enabled BOOLEAN NOT NULL DEFAULT true,

    reminder_hour INTEGER NOT NULL DEFAULT 19
        CHECK (reminder_hour BETWEEN 0 AND 23),

    reminder_minute INTEGER NOT NULL DEFAULT 0
        CHECK (reminder_minute BETWEEN 0 AND 59),

    before_due_hours INTEGER NOT NULL DEFAULT 2
        CHECK (before_due_hours BETWEEN 0 AND 24),

    theme TEXT NOT NULL DEFAULT 'system'
        CHECK (theme IN ('system', 'light', 'dark')),

    notch_trigger TEXT NOT NULL DEFAULT 'hover'
        CHECK (notch_trigger IN ('hover', 'click', 'shortcut')),

    notch_monitor TEXT NOT NULL DEFAULT 'primary'
        CHECK (notch_monitor IN ('primary', 'active')),

    version INTEGER NOT NULL DEFAULT 1
        CHECK (version >= 1),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

-- 5. Index untuk mempercepat pencarian
CREATE INDEX tasks_user_id_idx
    ON public.tasks(user_id);

CREATE INDEX tasks_user_updated_idx
    ON public.tasks(user_id, updated_at);

CREATE INDEX tasks_user_due_idx
    ON public.tasks(user_id, due_date)
    WHERE deleted_at IS NULL;

CREATE INDEX subtasks_task_id_idx
    ON public.subtasks(task_id, user_id);

CREATE INDEX attachments_task_id_idx
    ON public.attachments(task_id, user_id);

-- 6. Aktifkan keamanan Row Level Security
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

COMMIT;