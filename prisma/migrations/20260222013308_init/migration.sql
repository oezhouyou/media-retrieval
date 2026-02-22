-- CreateTable
CREATE TABLE "artists" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "artist_type" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "artists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media" (
    "id" TEXT NOT NULL,
    "media_name" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "artist_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "artists_full_name_artist_type_key" ON "artists"("full_name", "artist_type");

-- CreateIndex
CREATE UNIQUE INDEX "media_media_name_artist_id_key" ON "media"("media_name", "artist_id");

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_artist_id_fkey" FOREIGN KEY ("artist_id") REFERENCES "artists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
