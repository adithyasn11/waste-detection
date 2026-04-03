-- =============================================================
-- WasteVision AI — Phase 1.1: Add Profile Fields
-- Adds missing columns for complete profile functionality
-- =============================================================

-- Add missing columns to users table
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS profile_complete BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS location VARCHAR(255),
  ADD COLUMN IF NOT EXISTS organisation VARCHAR(255),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS trust_tier VARCHAR(20) NOT NULL DEFAULT 'bronze',
  ADD COLUMN IF NOT EXISTS trust_points INTEGER NOT NULL DEFAULT 0;

-- Create index for profile_complete to speed up queries
CREATE INDEX IF NOT EXISTS idx_users_profile_complete ON users(profile_complete);

-- Update existing users to have profile_complete = TRUE (legacy users)
-- New signups will have profile_complete = FALSE by default
UPDATE users SET profile_complete = TRUE WHERE profile_complete = FALSE AND full_name IS NOT NULL AND full_name != '';

COMMENT ON COLUMN users.profile_complete IS 'Whether user has completed the profile setup page';
COMMENT ON COLUMN users.bio IS 'User bio/description (max 280 chars enforced in app)';
COMMENT ON COLUMN users.location IS 'User location (City, Country)';
COMMENT ON COLUMN users.organisation IS 'Reporter organisation/team name';
COMMENT ON COLUMN users.phone IS 'Reporter contact phone number';
COMMENT ON COLUMN users.trust_tier IS 'User trust tier: bronze, silver, gold, platinum';
COMMENT ON COLUMN users.trust_points IS 'User trust score points';
