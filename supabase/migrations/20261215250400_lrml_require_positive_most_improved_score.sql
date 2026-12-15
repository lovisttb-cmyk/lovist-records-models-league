-- Most Improved is awarded only for a positive score gain.
alter table public.award_results add constraint award_results_most_improved_positive check(metric_key <> 'most_improved' or score > 0);
