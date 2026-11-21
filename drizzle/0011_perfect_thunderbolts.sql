CREATE TABLE `game` (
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
	`extra` blob,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `game_created_by_idx` ON `game` (`created_by`);--> statement-breakpoint
CREATE UNIQUE INDEX `game_creator_ext_id` ON `game` (`created_by`,`ext_id`);