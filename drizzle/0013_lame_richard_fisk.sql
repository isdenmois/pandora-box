PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_game` (
	`id` text PRIMARY KEY NOT NULL,
	`ext_id` text,
	`provider` text,
	`title` text NOT NULL,
	`poster` text,
	`poster_source` text,
	`year` integer,
	`released` text,
	`genres` blob,
	`platforms` blob,
	`rating` real,
	`reason` text,
	`played` text,
	`playedRating` integer,
	`playedComment` text,
	`plays` blob,
	`tags` blob,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`extra` blob,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_game`("id", "ext_id", "provider", "title", "poster", "poster_source", "year", "released", "genres", "platforms", "rating", "reason", "played", "playedRating", "playedComment", "plays", "tags", "created_by", "created_at", "extra") SELECT "id", "ext_id", "provider", "title", "poster", "poster_source", "year", "released", "genres", "platforms", "rating", "reason", "played", "playedRating", "playedComment", "plays", "tags", "created_by", strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), "extra" FROM `game`;--> statement-breakpoint
DROP TABLE `game`;--> statement-breakpoint
ALTER TABLE `__new_game` RENAME TO `game`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `game_created_by_idx` ON `game` (`created_by`);--> statement-breakpoint
CREATE UNIQUE INDEX `game_creator_ext_id` ON `game` (`created_by`,`ext_id`);
