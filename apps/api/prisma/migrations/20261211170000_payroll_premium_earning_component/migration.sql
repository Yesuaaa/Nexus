-- Premium earnings require a distinct identity from basic salary and allowances.
ALTER TYPE "PayrollRunItemComponentType" ADD VALUE IF NOT EXISTS 'PREMIUM_EARNING';
