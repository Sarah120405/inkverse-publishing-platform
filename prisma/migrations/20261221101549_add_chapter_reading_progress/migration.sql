-- AlterTable
ALTER TABLE "ReadingProgress" ADD COLUMN     "currentChapterId" TEXT,
ADD COLUMN     "scrollPosition" DOUBLE PRECISION NOT NULL DEFAULT 0;
