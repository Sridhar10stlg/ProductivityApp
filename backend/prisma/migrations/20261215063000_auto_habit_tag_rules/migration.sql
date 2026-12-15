-- Habits that tick themselves from the tags on the day's meals
UPDATE "IbsHabit" SET "auto" = 'NO_OUTSIDE_FOOD' WHERE "name" = 'No outside or fast food';
UPDATE "IbsHabit" SET "auto" = 'NO_SPICY_OILY' WHERE "name" = 'No spicy or oily food';
