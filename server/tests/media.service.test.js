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

jest.mock("../models/Post", () => ({ exists: jest.fn() }));

const { EventEmitter } = require("node:events");
const Post = require("../models/Post");
const mongoose = require("mongoose");
const {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  uploadPostMediaFile,
  validateMediaFile,
  findMediaFile,
  deletePostMediaFile,
} = require("../services/media.service");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR3sAAAAASUVORK5CYII=",
  "base64"
);

beforeEach(() => {
  jest.resetAllMocks();
  mongoose.connection.readyState = 1;
  mongoose.connection.db = {};
});

describe("validateMediaFile", () => {
  test.each([
    ["image/jpeg", "ffd8ffe000104a464946"],
    ["image/png", png.toString("hex")],
    ["image/gif", "47494638396101000100800000"],
    ["image/webp", "524946460c000000574542505650382000000000"],
    ["video/mp4", "000000146674797069736f6d000000006d703431"],
    ["video/quicktime", "0000001466747970717420200000000071742020"],
    ["video/webm", "1a45dfa3874282847765626d"],
  ])("accepts a matching %s header", (mimetype, hex) => {
    const buffer = Buffer.from(hex, "hex");
    expect(validateMediaFile({ mimetype, size: buffer.length, buffer })).toBe(
      mimetype.split("/")[0]
    );
  });

  test.each([
    ["image/png", Buffer.from("<html>not media</html>")],
    ["video/mp4", png],
    [
      "video/mp4",
      Buffer.from("0000001466747970617669660000000061766966", "hex"),
    ],
    ["video/webm", Buffer.from("1a45dfa38b4282886d6174726f736b61", "hex")],
    ["image/png", png.subarray(0, 8)],
  ])("rejects bytes that do not match %s", async (mimetype, buffer) => {
    await expect(
      uploadPostMediaFile({ mimetype, size: buffer.length, buffer })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
    expect(mongoose.mongo.GridFSBucket).not.toHaveBeenCalled();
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
        buffer: png,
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
      buffer: png,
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

test("deletes the uploaded file by its GridFS object ID", async () => {
  const id = new mongoose.Types.ObjectId();
  const deleteFile = jest.fn().mockResolvedValue(undefined);
  mongoose.mongo.GridFSBucket.mockImplementation(() => ({
    delete: deleteFile,
  }));

  await deletePostMediaFile(String(id));

  expect(deleteFile).toHaveBeenCalledWith(id);
});

describe("findMediaFile", () => {
  test("rejects invalid file ids with 404", async () => {
    await expect(findMediaFile("not-an-id")).rejects.toMatchObject({
      code: "MEDIA_NOT_FOUND",
      status: 404,
    });
  });

  test("rejects a file without an active owning post before reading GridFS", async () => {
    const id = String(new mongoose.Types.ObjectId());
    const find = jest.fn();
    mongoose.mongo.GridFSBucket.mockImplementation(() => ({ find }));
    Post.exists.mockResolvedValue(null);

    await expect(findMediaFile(id)).rejects.toMatchObject({
      code: "MEDIA_NOT_FOUND",
      status: 404,
    });
    expect(Post.exists).toHaveBeenCalledWith({
      "media.fileId": id,
      status: "active",
    });
    expect(find).not.toHaveBeenCalled();
  });

  test("throws 404 when the file is missing from GridFS", async () => {
    const id = String(new mongoose.Types.ObjectId());
    Post.exists.mockResolvedValue({ _id: new mongoose.Types.ObjectId() });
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
