-- ImeTube PostgreSQL Schema + RLS + Triggers + Storage Policies

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  handle text UNIQUE NOT NULL,
  name text NOT NULL,
  avatar_color text NOT NULL DEFAULT '#ff3358',
  avatar_url text,
  banner_url text,
  bio text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Videos
CREATE TABLE IF NOT EXISTS public.videos (
  id text PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Технологии',
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('processing', 'ready', 'failed')),
  duration_sec double precision NOT NULL DEFAULT 0,
  width integer NOT NULL DEFAULT 0,
  height integer NOT NULL DEFAULT 0,
  video_url text NOT NULL,
  hls_url text,
  thumbnail_url text,
  sprite_url text,
  sprite_cols integer NOT NULL DEFAULT 5,
  sprite_rows integer NOT NULL DEFAULT 1,
  sprite_interval_sec double precision NOT NULL DEFAULT 2,
  sprite_thumb_w integer NOT NULL DEFAULT 160,
  sprite_thumb_h integer NOT NULL DEFAULT 90,
  sprite_frame_count integer NOT NULL DEFAULT 0,
  views_count bigint NOT NULL DEFAULT 0,
  likes_count integer NOT NULL DEFAULT 0,
  dislikes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Video Chapters
CREATE TABLE IF NOT EXISTS public.video_chapters (
  id bigserial PRIMARY KEY,
  video_id text NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  start_sec integer NOT NULL,
  title text NOT NULL
);

-- 4. Video Reactions
CREATE TABLE IF NOT EXISTS public.video_reactions (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_id text NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  value smallint NOT NULL CHECK (value IN (-1, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);

-- 5. Subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  subscriber_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subscriber_id, channel_id)
);

-- 6. Comments
CREATE TABLE IF NOT EXISTS public.comments (
  id text PRIMARY KEY,
  video_id text NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id text REFERENCES public.comments(id) ON DELETE CASCADE,
  body text NOT NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  likes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Comment Likes
CREATE TABLE IF NOT EXISTS public.comment_likes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment_id text NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, comment_id)
);

-- 8. Watch History
CREATE TABLE IF NOT EXISTS public.watch_history (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_id text NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  last_position_sec double precision NOT NULL DEFAULT 0,
  watched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);

-- 9. Feed Filters
CREATE TABLE IF NOT EXISTS public.feed_filters (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('video', 'channel')),
  target_id text NOT NULL,
  reason text NOT NULL DEFAULT 'not_interested',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_videos_author_created ON public.videos(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_category_created ON public.videos(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_chapters_video_start ON public.video_chapters(video_id, start_sec);
CREATE INDEX IF NOT EXISTS idx_comments_video_parent_created ON public.comments(video_id, parent_id, created_at);
CREATE INDEX IF NOT EXISTS idx_subscriptions_channel ON public.subscriptions(channel_id);
CREATE INDEX IF NOT EXISTS idx_watch_history_user_watched ON public.watch_history(user_id, watched_at DESC);
CREATE INDEX IF NOT EXISTS idx_feed_filters_user ON public.feed_filters(user_id);

-- Triggers for reaction & comment like counters
CREATE OR REPLACE FUNCTION public.sync_video_reaction_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_video text;
BEGIN
  target_video := COALESCE(NEW.video_id, OLD.video_id);
  UPDATE public.videos
  SET
    likes_count = (SELECT count(*) FROM public.video_reactions WHERE video_id = target_video AND value = 1),
    dislikes_count = (SELECT count(*) FROM public.video_reactions WHERE video_id = target_video AND value = -1)
  WHERE id = target_video;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_video_reaction_counts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_video_reaction_counts ON public.video_reactions;
CREATE TRIGGER trg_sync_video_reaction_counts
AFTER INSERT OR UPDATE OR DELETE ON public.video_reactions
FOR EACH ROW EXECUTE FUNCTION public.sync_video_reaction_counts();

CREATE OR REPLACE FUNCTION public.sync_comment_like_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_comment text;
BEGIN
  target_comment := COALESCE(NEW.comment_id, OLD.comment_id);
  UPDATE public.comments
  SET likes_count = (SELECT count(*) FROM public.comment_likes WHERE comment_id = target_comment)
  WHERE id = target_comment;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_comment_like_counts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_comment_like_counts ON public.comment_likes;
CREATE TRIGGER trg_sync_comment_like_counts
AFTER INSERT OR DELETE ON public.comment_likes
FOR EACH ROW EXECUTE FUNCTION public.sync_comment_like_counts();

-- RPC for atomic view increment
CREATE OR REPLACE FUNCTION public.increment_video_view(p_video_id text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_views bigint;
BEGIN
  UPDATE public.videos
  SET views_count = views_count + 1
  WHERE id = p_video_id AND status = 'ready'
  RETURNING views_count INTO new_views;
  RETURN COALESCE(new_views, 0);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_video_view(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_video_view(text) TO anon, authenticated;

-- Enable RLS on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feed_filters ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_all" ON public.profiles
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE TO authenticated USING ((select auth.uid()) = id);

-- Videos policies
DROP POLICY IF EXISTS "videos_select_ready_or_own" ON public.videos;
CREATE POLICY "videos_select_ready_or_own" ON public.videos
  FOR SELECT TO anon, authenticated
  USING (status = 'ready' OR (select auth.uid()) = author_id);

DROP POLICY IF EXISTS "videos_insert_own" ON public.videos;
CREATE POLICY "videos_insert_own" ON public.videos
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "videos_update_own" ON public.videos;
CREATE POLICY "videos_update_own" ON public.videos
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = author_id)
  WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "videos_delete_own" ON public.videos;
CREATE POLICY "videos_delete_own" ON public.videos
  FOR DELETE TO authenticated USING ((select auth.uid()) = author_id);

-- Video chapters policies
DROP POLICY IF EXISTS "chapters_select_all" ON public.video_chapters;
CREATE POLICY "chapters_select_all" ON public.video_chapters
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "chapters_insert_author" ON public.video_chapters;
CREATE POLICY "chapters_insert_author" ON public.video_chapters
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS "chapters_update_author" ON public.video_chapters;
CREATE POLICY "chapters_update_author" ON public.video_chapters
  FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS "chapters_delete_author" ON public.video_chapters;
CREATE POLICY "chapters_delete_author" ON public.video_chapters
  FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  );

-- Video reactions policies
DROP POLICY IF EXISTS "reactions_select_own" ON public.video_reactions;
CREATE POLICY "reactions_select_own" ON public.video_reactions
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "reactions_insert_own" ON public.video_reactions;
CREATE POLICY "reactions_insert_own" ON public.video_reactions
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "reactions_update_own" ON public.video_reactions;
CREATE POLICY "reactions_update_own" ON public.video_reactions
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "reactions_delete_own" ON public.video_reactions;
CREATE POLICY "reactions_delete_own" ON public.video_reactions
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Subscriptions policies
DROP POLICY IF EXISTS "subs_select_all" ON public.subscriptions;
CREATE POLICY "subs_select_all" ON public.subscriptions
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "subs_insert_own" ON public.subscriptions;
CREATE POLICY "subs_insert_own" ON public.subscriptions
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = subscriber_id);

DROP POLICY IF EXISTS "subs_delete_own" ON public.subscriptions;
CREATE POLICY "subs_delete_own" ON public.subscriptions
  FOR DELETE TO authenticated USING ((select auth.uid()) = subscriber_id);

-- Comments policies
DROP POLICY IF EXISTS "comments_select_all" ON public.comments;
CREATE POLICY "comments_select_all" ON public.comments
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "comments_insert_own" ON public.comments;
CREATE POLICY "comments_insert_own" ON public.comments
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "comments_update_author_or_video_owner" ON public.comments;
CREATE POLICY "comments_update_author_or_video_owner" ON public.comments
  FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = author_id OR
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  )
  WITH CHECK (
    (select auth.uid()) = author_id OR
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS "comments_delete_author_or_video_owner" ON public.comments;
CREATE POLICY "comments_delete_author_or_video_owner" ON public.comments
  FOR DELETE TO authenticated
  USING (
    (select auth.uid()) = author_id OR
    EXISTS (SELECT 1 FROM public.videos v WHERE v.id = video_id AND v.author_id = (select auth.uid()))
  );

-- Comment likes policies
DROP POLICY IF EXISTS "comment_likes_select_own" ON public.comment_likes;
CREATE POLICY "comment_likes_select_own" ON public.comment_likes
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "comment_likes_insert_own" ON public.comment_likes;
CREATE POLICY "comment_likes_insert_own" ON public.comment_likes
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "comment_likes_delete_own" ON public.comment_likes;
CREATE POLICY "comment_likes_delete_own" ON public.comment_likes
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Watch history policies
DROP POLICY IF EXISTS "history_select_own" ON public.watch_history;
CREATE POLICY "history_select_own" ON public.watch_history
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "history_insert_own" ON public.watch_history;
CREATE POLICY "history_insert_own" ON public.watch_history
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "history_update_own" ON public.watch_history;
CREATE POLICY "history_update_own" ON public.watch_history
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "history_delete_own" ON public.watch_history;
CREATE POLICY "history_delete_own" ON public.watch_history
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Feed filters policies
DROP POLICY IF EXISTS "filters_select_own" ON public.feed_filters;
CREATE POLICY "filters_select_own" ON public.feed_filters
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "filters_insert_own" ON public.feed_filters;
CREATE POLICY "filters_insert_own" ON public.feed_filters
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "filters_update_own" ON public.feed_filters;
CREATE POLICY "filters_update_own" ON public.feed_filters
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "filters_delete_own" ON public.feed_filters;
CREATE POLICY "filters_delete_own" ON public.feed_filters
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

-- Storage bucket 'media' (50 MB limit, public read)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('media', 'media', true, 52428800)
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 52428800;

DROP POLICY IF EXISTS "media_select_public" ON storage.objects;
CREATE POLICY "media_select_public" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'media');

DROP POLICY IF EXISTS "media_insert_own_folder" ON storage.objects;
CREATE POLICY "media_insert_own_folder" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media' AND
    (storage.foldername(name))[2] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "media_update_own_folder" ON storage.objects;
CREATE POLICY "media_update_own_folder" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'media' AND
    (storage.foldername(name))[2] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'media' AND
    (storage.foldername(name))[2] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "media_delete_own_folder" ON storage.objects;
CREATE POLICY "media_delete_own_folder" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'media' AND
    (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- Explicit Data API role grants (enforced by RLS above)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.profiles, public.videos, public.video_chapters, public.subscriptions, public.comments TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.videos, public.video_chapters, public.video_reactions, public.subscriptions, public.comments, public.comment_likes, public.watch_history, public.feed_filters TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
