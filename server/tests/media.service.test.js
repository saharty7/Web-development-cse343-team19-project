jest.mock("mongoose", () => {
  const actual = jest.requireActual("mongoose");
  return {
    ...actual,
    connection: { readyState: 1, db: {} },
    mongo: {
      GridFSBucket: jest.fn(),
    },
  };
});

const { EventEmitter } = require("node:events");
const mongoose = require("mongoose");
const {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  uploadPostMediaFile,
  validateMediaFile,
  findMediaFile,
} = require("../services/media.service");

beforeEach(() => {
  jest.clearAllMocks();
  mongoose.connection.readyState = 1;
  mongoose.connection.db = {};
});

describe("validateMediaFile", () => {
  test("accepts valid images and videos", () => {
    expect(validateMediaFile({ mimetype: "image/png", size: 1024 })).toBe(
      "image"
    );
    expect(validateMediaFile({ mimetype: "video/mp4", size: 1024 })).toBe(
      "video"
    );
  });

  test("rejects unsupported file types", () => {
    expect(() =>
      validateMediaFile({ mimetype: "application/pdf", size: 1024 })
    ).toThrow(
      "Only JPG, PNG, GIF, WEBP images and MP4, WEBM, MOV videos are allowed"
    );
  });

  test("rejects images larger than 5 MB", () => {
    expect(() =>
      validateMediaFile({ mimetype: "image/jpeg", size: MAX_IMAGE_BYTES + 1 })
    ).toThrow("Image must be 5 MB or smaller");
  });

  test("rejects videos larger than 25 MB", () => {
    expect(() =>
      validateMediaFile({ mimetype: "video/mp4", size: MAX_VIDEO_BYTES + 1 })
    ).toThrow("Video must be 25 MB or smaller");
  });
});

describe("uploadPostMediaFile", () => {
  test("throws 503 when database is not connected", async () => {
    mongoose.connection.readyState = 0;

    await expect(
      uploadPostMediaFile({
        mimetype: "image/png",
        size: 100,
        buffer: Buffer.from("img"),
      })
    ).rejects.toMatchObject({ code: "MEDIA_UNAVAILABLE", status: 503 });
  });

  test("stores media in GridFS and returns url, type and fileId", async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const fakeStream = new EventEmitter();
    fakeStream.id = fakeId;
    fakeStream.end = jest.fn(() => fakeStream.emit("finish"));

    const openUploadStream = jest.fn(() => fakeStream);
    mongoose.mongo.GridFSBucket.mockImplementation(() => ({
      openUploadStream,
    }));

    const result = await uploadPostMediaFile({
      originalname: "photo.png",
      mimetype: "image/png",
      size: 100,
      buffer: Buffer.from("img"),
    });

    expect(openUploadStream).toHaveBeenCalledWith("photo.png", {
      metadata: { kind: "image", contentType: "image/png" },
    });
    expect(result).toEqual({
      url: `/api/media/${fakeId}`,
      type: "image",
      fileId: String(fakeId),
    });
  });
});

describe("findMediaFile", () => {
  test("rejects invalid file ids with 404", async () => {
    await expect(findMediaFile("not-an-id")).rejects.toMatchObject({
      code: "MEDIA_NOT_FOUND",
      status: 404,
    });
  });

  test("throws 404 when the file is missing from GridFS", async () => {
    const id = String(new mongoose.Types.ObjectId());
    mongoose.mongo.GridFSBucket.mockImplementation(() => ({
      find: jest.fn(() => ({
        limit: jest.fn().mockReturnThis(),
        toArray: jest.fn().mockResolvedValue([]),
      })),
    }));

    await expect(findMediaFile(id)).rejects.toMatchObject({
      code: "MEDIA_NOT_FOUND",
      status: 404,
    });
  });
});
