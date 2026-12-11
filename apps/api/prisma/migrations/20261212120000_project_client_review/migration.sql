-- Keep this entry retryable on databases that already applied the original migration.
ALTER TYPE "ProjectStatus" ADD VALUE IF NOT EXISTS 'CLIENT_REVIEW' AFTER 'IN_PROGRESS';
