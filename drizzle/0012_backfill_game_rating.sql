-- Seed `rating` for games added before provider scores were stored. RAWG's community score is
-- 0-5 and Metacritic is 0-100, while the column is 0-10: prefer community *2, else Metacritic /10.
-- Only empty ratings are filled, so a rating the user already typed is never overwritten.
UPDATE `game`
SET `rating` = CASE
  WHEN json_extract(`extra`, '$.rawgRating') > 0
    THEN ROUND(json_extract(`extra`, '$.rawgRating') * 2, 2)
  WHEN json_extract(`extra`, '$.metacritic') > 0
    THEN ROUND(json_extract(`extra`, '$.metacritic') / 10.0, 2)
  ELSE `rating`
END
WHERE `rating` IS NULL
  AND `extra` IS NOT NULL
  AND json_valid(`extra`);
