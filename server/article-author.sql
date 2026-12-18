-- 在基础表创建后手动执行。旧文的作者由维护者核对后单独分配。
ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS "authorId" uuid REFERENCES public.users(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS articles_author_page_idx
  ON public.articles ("authorId", "createdAt" DESC, id ASC);
