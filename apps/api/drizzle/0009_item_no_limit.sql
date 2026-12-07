SET LOCAL lock_timeout = '5s';--> statement-breakpoint
SET LOCAL statement_timeout = '30s';--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "no_limit" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- A No limit item has no wanted number (D119), so it stays out of the claimed-versus-wanted
-- figures. Same columns in the same order: replacing the view keeps stats_reader's grant.
CREATE OR REPLACE VIEW stats.overview AS
WITH list_sizes AS (
  SELECT wishlist_id, count(*)::int AS n FROM items GROUP BY wishlist_id
), claimed AS (
  -- An item claimed past what the owner now wants counts once.
  SELECT i.wishlist_id, i.no_limit, least(sum(c.quantity), i.quantity) AS units
  FROM items i JOIN claims c ON c.item_id = i.id
  GROUP BY i.id
)
SELECT
  (SELECT count(*) FROM users)::int AS accounts,
  (SELECT count(*) FROM users WHERE email_verified_at IS NOT NULL)::int AS verified_accounts,
  (SELECT count(*) FROM list_sizes)::int AS lists_with_items,
  (SELECT count(*) FROM items)::int AS items,
  (SELECT count(*) FROM items WHERE url IS NULL)::int AS ideas,
  (SELECT count(*) FROM items WHERE url IS NOT NULL)::int AS link_items,
  (SELECT count(DISTINCT item_id) FROM item_tags)::int AS items_with_tags,
  (SELECT count(*) FROM tags)::int AS tags,
  (SELECT round(avg(n), 1) FROM list_sizes) AS avg_items_per_list,
  (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY n))::numeric, 1) FROM list_sizes)
    AS median_items_per_list,
  (SELECT max(n) FROM list_sizes) AS max_items_per_list,
  (SELECT count(*) FROM claims)::int AS claims,
  (SELECT coalesce(sum(units), 0) FROM claimed WHERE NOT no_limit)::int AS claimed_units,
  (SELECT coalesce(sum(quantity), 0) FROM items WHERE NOT no_limit)::int AS wanted_units,
  (SELECT round(coalesce(sum(units), 0)::numeric
                / nullif((SELECT sum(quantity) FROM items WHERE NOT no_limit), 0), 2)
     FROM claimed WHERE NOT no_limit) AS claimed_share,
  (SELECT count(DISTINCT wishlist_id) FROM claimed)::int AS lists_with_claims,
  -- A link whose claim is gone is a note, not a linked claim.
  (SELECT count(*) FROM claim_links WHERE claim_id IS NOT NULL)::int AS linked_claims,
  (SELECT count(*) FROM claim_links WHERE claim_id IS NOT NULL AND bought_at IS NOT NULL)::int
    AS bought_ticks,
  (SELECT count(*) FROM wishlists WHERE show_claims_to_owner)::int AS owners_showing_claims,
  (SELECT count(*) FROM wishlists WHERE suggest_tags)::int AS lists_suggesting_tags;
