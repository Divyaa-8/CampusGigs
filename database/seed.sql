-- ============================================================
-- CampusGigs — Sample Seed Data (MySQL 8.0)
-- Note: For live bcrypt-hashed demo passwords, run:
--   npm run db:setup
-- All seeded accounts below share the password: password123
-- (bcrypt hash generated with cost factor 10)
-- ============================================================

USE campusgigs;

-- Clear existing rows safely before reseeding
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE reviews;
TRUNCATE TABLE payments;
TRUNCATE TABLE applications;
TRUNCATE TABLE tasks;
TRUNCATE TABLE users;
SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- Users (password for all demo accounts: password123)
-- Note: `npm run db:setup` regenerates real bcrypt hashes dynamically.
-- ------------------------------------------------------------
INSERT INTO users (id, name, email, password_hash, role_enum, is_admin) VALUES
  (1, 'Meera S.',    'meera@campus.edu',   '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'poster', 0),
  (2, 'Rahul K.',    'rahul@campus.edu',   '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'both',   0),
  (3, 'Ayaan F.',    'ayaan@campus.edu',   '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'poster', 0),
  (4, 'Divya N.',    'divya@campus.edu',   '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'both',   0),
  (5, 'Fatima Z.',   'fatima@campus.edu',  '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'poster', 0),
  (6, 'Wei L.',      'wei@campus.edu',     '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'both',   0),
  (7, 'Sana T.',     'sana@campus.edu',    '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'tasker', 0),
  (8, 'Karthik V.',  'karthik@campus.edu', '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'tasker', 0),
  (9, 'Priya M.',    'priya@campus.edu',   '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'both',   0),
  (10,'Campus Admin','admin@campus.edu',   '$2a$10$SRsCuR4xRCOd8RIEs7ei1eYhZffvIPOCvScSpb/hT/H45RsVDc7pW', 'both',   1);

-- ------------------------------------------------------------
-- Tasks (mirrors the CampusGigs prototype seed tasks)
-- ------------------------------------------------------------
INSERT INTO tasks (id, poster_id, title, description, category, budget, deadline, status) VALUES
  (1, 1, 'Design a poster for the annual tech fest',
      'Need an A2 poster in a bold, modern style for our tech fest. Should include event name, date, and sponsor logos. Source files in Figma or PSD.',
      'design', 500.00, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'open'),

  (2, 2, 'Proofread a 40-page thesis draft',
      'Looking for someone to proofread grammar, punctuation and formatting consistency across a 40-page engineering thesis. APA references.',
      'writing', 450.00, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'open'),

  (3, 3, '1-on-1 DBMS tutoring before exam',
      'Need help understanding normalization and transactions before Friday''s exam. Prefer evening slots, 1 hour session.',
      'tutoring', 300.00, DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'open'),

  (4, 4, 'Pick up and drop a courier package',
      'A package needs to be picked up from the campus post office and dropped at Block C reception before 6pm today.',
      'errands', 150.00, CURDATE(), 'assigned'),

  (5, 5, 'Set up chairs and banners for cultural night',
      'Need 3-4 people for an hour to help set up seating and hang banners in the main auditorium before the show.',
      'events', 250.00, DATE_ADD(CURDATE(), INTERVAL 1 DAY), 'open'),

  (6, 6, 'Fix a laptop dual-boot issue',
      'My laptop won''t boot into Windows after installing Ubuntu alongside it. Need someone comfortable with GRUB and partitioning.',
      'tech', 400.00, DATE_ADD(CURDATE(), INTERVAL 4 DAY), 'completed');

-- ------------------------------------------------------------
-- Applications
-- ------------------------------------------------------------
INSERT INTO applications (id, task_id, tasker_id, bid_amount, message, status) VALUES
  (1, 2, 7, 400.00, 'I proofread 3 theses last semester, can share references.', 'pending'),
  (2, 4, 8, 150.00, 'I''m near the post office right now, can do it in 20 mins.', 'accepted'),
  (3, 6, 9, 350.00, 'Fixed this exact issue for a friend last month.', 'accepted');

-- ------------------------------------------------------------
-- Payments (escrow pending for assigned task #4, released for completed task #6)
-- ------------------------------------------------------------
INSERT INTO payments (id, task_id, amount, status) VALUES
  (1, 4, 150.00, 'pending'),
  (2, 6, 350.00, 'released');

-- ------------------------------------------------------------
-- Reviews (mutual reviews on completed task #6)
-- ------------------------------------------------------------
INSERT INTO reviews (id, task_id, reviewer_id, reviewee_id, rating, comment) VALUES
  (1, 6, 6, 9, 5, 'Priya fixed GRUB and restored Windows in under 30 minutes. Super helpful!'),
  (2, 6, 9, 6, 5, 'Clear problem description and quick payment release. Great to work with.');
