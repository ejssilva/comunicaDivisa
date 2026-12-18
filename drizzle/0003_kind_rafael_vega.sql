CREATE TABLE `message_attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`messageId` int,
	`conversationId` int NOT NULL,
	`uploaderId` int NOT NULL,
	`fileName` varchar(255) NOT NULL,
	`mimeType` varchar(160) NOT NULL,
	`size` int NOT NULL,
	`storageKey` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `message_attachments_id` PRIMARY KEY(`id`)
);
