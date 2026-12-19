-- ============================================================
-- CampusGigs — MySQL 8.0 Database Schema (Phase 2)
-- Core tables: users, tasks, applications, payments, reviews
-- ============================================================

CREATE DATABASE IF NOT EXISTS campusgigs
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campusgigs;

-- Disable FK checks temporarily so table creation / reset order is clean
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS ratings; -- legacy table replaced by reviews
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS applications;
DROP TABLE IF EXISTS tasks;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- 1. users
-- ------------------------------------------------------------
CREATE TABLE users (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(100) NOT NULL,
  email          VARCHAR(191) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role_enum      ENUM('poster', 'tasker', 'both') NOT NULL DEFAULT 'both',
  is_admin       TINYINT(1) NOT NULL DEFAULT 0,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT uq_users_email UNIQUE (email),
  CONSTRAINT chk_users_name_len CHECK (CHAR_LENGTH(TRIM(name)) >= 2)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 2. tasks
-- ------------------------------------------------------------
CREATE TABLE tasks (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  poster_id    INT UNSIGNED NOT NULL,
  title        VARCHAR(160) NOT NULL,
  description  TEXT NOT NULL,
  category     ENUM('design', 'writing', 'tech', 'errands', 'tutoring', 'events') NOT NULL,
  budget       DECIMAL(10, 2) NOT NULL,
  deadline     DATE NOT NULL,
  status       ENUM('open', 'assigned', 'completed', 'cancelled') NOT NULL DEFAULT 'open',
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_tasks_poster
    FOREIGN KEY (poster_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_tasks_budget_positive CHECK (budget > 0),
  CONSTRAINT chk_tasks_title_len CHECK (CHAR_LENGTH(TRIM(title)) >= 5),

  INDEX idx_tasks_poster (poster_id),
  INDEX idx_tasks_status_category (status, category),
  INDEX idx_tasks_deadline (deadline),
  INDEX idx_tasks_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 3. applications
-- ------------------------------------------------------------
CREATE TABLE applications (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id     INT UNSIGNED NOT NULL,
  tasker_id   INT UNSIGNED NOT NULL,
  bid_amount  DECIMAL(10, 2) NOT NULL,
  message     TEXT NOT NULL,
  status      ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_applications_task
    FOREIGN KEY (task_id) REFERENCES tasks (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_applications_tasker
    FOREIGN KEY (tasker_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_applications_task_tasker UNIQUE (task_id, tasker_id),
  CONSTRAINT chk_applications_bid_positive CHECK (bid_amount > 0),

  INDEX idx_applications_task (task_id),
  INDEX idx_applications_tasker (tasker_id),
  INDEX idx_applications_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 4. payments
--    One escrow payment record per assigned/completed task.
--    Created with status='pending' when a bid is accepted,
--    updated to status='released' when the task is completed.
-- ------------------------------------------------------------
CREATE TABLE payments (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id     INT UNSIGNED NOT NULL,
  amount      DECIMAL(10, 2) NOT NULL,
  status      ENUM('pending', 'released') NOT NULL DEFAULT 'pending',
  `timestamp` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_payments_task
    FOREIGN KEY (task_id) REFERENCES tasks (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_payments_task UNIQUE (task_id),
  CONSTRAINT chk_payments_amount_positive CHECK (amount > 0),

  INDEX idx_payments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 5. reviews
--    Each participant (poster or accepted tasker) may leave
--    one review for the other party on a completed task.
-- ------------------------------------------------------------
CREATE TABLE reviews (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id      INT UNSIGNED NOT NULL,
  reviewer_id  INT UNSIGNED NOT NULL,
  reviewee_id  INT UNSIGNED NOT NULL,
  rating       TINYINT UNSIGNED NOT NULL,
  comment      TEXT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_reviews_task
    FOREIGN KEY (task_id) REFERENCES tasks (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_reviewer
    FOREIGN KEY (reviewer_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_reviewee
    FOREIGN KEY (reviewee_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_reviews_task_pair UNIQUE (task_id, reviewer_id, reviewee_id),
  CONSTRAINT chk_reviews_rating_range CHECK (rating BETWEEN 1 AND 5),

  INDEX idx_reviews_task (task_id),
  INDEX idx_reviews_reviewee (reviewee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Note: MySQL 8.0 forbids referencing FK columns (ON DELETE/UPDATE CASCADE)
-- inside a CHECK constraint, so self-review prevention is enforced via triggers
-- below (and also in POST /api/tasks/:id/reviews).
CREATE TRIGGER trg_reviews_no_self_insert
BEFORE INSERT ON reviews
FOR EACH ROW
  SET NEW.reviewer_id = IF(
    NEW.reviewer_id = NEW.reviewee_id,
    NULL,
    NEW.reviewer_id
  );

CREATE TRIGGER trg_reviews_no_self_update
BEFORE UPDATE ON reviews
FOR EACH ROW
  SET NEW.reviewer_id = IF(
    NEW.reviewer_id = NEW.reviewee_id,
    NULL,
    NEW.reviewer_id
  );
