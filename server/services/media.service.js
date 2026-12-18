const mongoose = require("mongoose");
const AppError = require("../errors/AppError");
const Post = require("../models/Post");

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function isSupportedMediaType(mimetype) {
  return IMAGE_TYPES.has(mimetype) || VIDEO_TYPES.has(mimetype);
}

function getMediaKind(mimetype) {
  if (IMAGE_TYPES.has(mimetype)) return "image";
  if (VIDEO_TYPES.has(mimetype)) return "video";
  return null;
}

const MP4_BRANDS =
  /^(?:isom|iso[2-9]|mp4[12]|avc1|dash|M4V[ HP]|MSNV|mp71|cmf[cs]|av01)$/;

function hasWebmHeader(buffer) {
  if (buffer.length < 5 || buffer.readUInt32BE(0) !== 0x1a45dfa3) return false;

  // The WebM DocType must be inside the EBML header.
  let sizeBytes = 1;
  let marker = 0x80;
  while (sizeBytes <= 4 && !(buffer[4] & marker)) {
    sizeBytes += 1;
    marker >>= 1;
  }
  const headerStart = 4 + sizeBytes;
  if (sizeBytes > 4 || buffer.length < headerStart) return false;

  let headerSize = buffer[4] & (marker - 1);
  for (let i = 5; i < headerStart; i += 1) {
    headerSize = headerSize * 256 + buffer[i];
  }
  const headerEnd = headerStart + headerSize;
  if (headerEnd > buffer.length) return false;
  return buffer
    .subarray(headerStart, headerEnd)
    .includes(Buffer.from("4282847765626d", "hex"));
}

function matchesMediaType(buffer, mimetype) {
  if (!Buffer.isBuffer(buffer)) return false;
  switch (mimetype) {
    case "image/jpeg":
      return (
        buffer.length >= 4 &&
        buffer.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))
      );
    case "image/png":
      return (
        buffer.length >= 33 &&
        buffer.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) &&
        buffer.readUInt32BE(8) === 13 &&
        buffer.toString("latin1", 12, 16) === "IHDR"
      );
    case "image/gif":
      return (
        buffer.length >= 13 &&
        /^GIF8[79]a$/.test(buffer.toString("latin1", 0, 6))
      );
    case "image/webp":
      return (
        buffer.length >= 20 &&
        buffer.toString("latin1", 0, 4) === "RIFF" &&
        buffer.readUInt32LE(4) === buffer.length - 8 &&
        /^WEBPVP8[ LX]$/.test(buffer.toString("latin1", 8, 16))
      );
    case "video/webm":
      return hasWebmHeader(buffer);
    case "video/mp4":
    case "video/quicktime": {
      if (buffer.length < 16 || buffer.toString("latin1", 4, 8) !== "ftyp")
        return false;
      const boxSize = buffer.readUInt32BE(0);
      if (boxSize < 16 || boxSize > buffer.length || boxSize % 4 !== 0)
        return false;

      const brand = buffer.toString("latin1", 8, 12);
      return mimetype === "video/quicktime"
        ? brand === "qt  "
        : MP4_BRANDS.test(brand);
    }
    default:
      return false;
  }
}

function validateMediaFile(file) {
  if (!file) {
    throw new AppError("VALIDATION_ERROR", "Media file is required", 400);
  }
  const kind = getMediaKind(file.mimetype);
  if (!kind) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Only JPG, PNG, GIF, WEBP images and MP4, WEBM, MOV videos are allowed",
      400
    );
  }
  const maxBytes = kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (Math.max(file.size ?? 0, file.buffer?.length ?? 0) > maxBytes) {
    throw new AppError(
      "VALIDATION_ERROR",
      kind === "video"
        ? "Video must be 25 MB or smaller"
        : "Image must be 5 MB or smaller",
      400
    );
  }
  if (!matchesMediaType(file.buffer, file.mimetype)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Media contents do not match the declared file type",
      400
    );
  }
  return kind;
}

function getBucket() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new AppError(
      "MEDIA_UNAVAILABLE",
      "Media storage is unavailable without a database connection",
      503
    );
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: "postMedia",
  });
}

async function uploadPostMediaFile(file) {
  const kind = validateMediaFile(file);
  const bucket = getBucket();

  const fileId = await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(
      file.originalname || `upload.${kind === "video" ? "mp4" : "png"}`,
      {
        metadata: { kind, contentType: file.mimetype },
      }
    );
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve(uploadStream.id));
    uploadStream.end(file.buffer);
  });

  return {
    url: `/api/media/${fileId}`,
    type: kind,
    fileId: String(fileId),
  };
}

async function deletePostMediaFile(id) {
  await getBucket().delete(new mongoose.Types.ObjectId(id));
}

async function findMediaFile(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError("MEDIA_NOT_FOUND", "Media not found", 404);
  }

  const bucket = getBucket();
  const objectId = new mongoose.Types.ObjectId(id);
  const activePost = await Post.exists({
    "media.fileId": String(objectId),
    status: "active",
  });
  if (!activePost) {
    throw new AppError("MEDIA_NOT_FOUND", "Media not found", 404);
  }

  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  const file = files[0];
  if (!file) {
    throw new AppError("MEDIA_NOT_FOUND", "Media not found", 404);
  }

  return { bucket, objectId, file };
}

module.exports = {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  isSupportedMediaType,
  validateMediaFile,
  uploadPostMediaFile,
  deletePostMediaFile,
  findMediaFile,
};
