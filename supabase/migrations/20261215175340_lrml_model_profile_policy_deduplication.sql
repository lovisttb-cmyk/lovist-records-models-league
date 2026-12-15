drop policy if exists "Models can manage own approved or pending profile" on public.models;
drop policy if exists "Model owners can add portfolio entries" on public.model_portfolios;
drop policy if exists "Model owners can update portfolio entries" on public.model_portfolios;
drop policy if exists "Model owners can delete portfolio entries" on public.model_portfolios;
drop policy if exists "Published portfolios or owner can read" on public.model_portfolios;