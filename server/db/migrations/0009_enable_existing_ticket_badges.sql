UPDATE events SET badge_enabled = 1 WHERE type IN ('ticket', 'both') AND badge_enabled = 0;
