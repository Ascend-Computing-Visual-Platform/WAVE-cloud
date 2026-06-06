import { describe, expect, it } from "vitest";
import {
  imageKey,
  parseImageKey,
  groupKeysByProject,
  sortWorkspaceImages,
  FILTER_ALL,
  SPLIT_LABELS,
} from "@/pages/Projects/list/assetLibraryUtils";
import type { WorkspaceImage } from "@/pages/Projects/list/assetLibraryUtils";

describe("assetLibraryUtils", () => {
  describe("imageKey", () => {
    it("should create a key from projectSlug and id", () => {
      const img = { projectSlug: "my-project", id: "img-123" };
      expect(imageKey(img)).toBe("my-project:img-123");
    });

    it("should handle special characters in projectSlug", () => {
      const img = { projectSlug: "my-project-v2", id: "img-456" };
      expect(imageKey(img)).toBe("my-project-v2:img-456");
    });
  });

  describe("parseImageKey", () => {
    it("should parse a valid key", () => {
      const result = parseImageKey("my-project:img-123");
      expect(result).toEqual({ projectSlug: "my-project", imageId: "img-123" });
    });

    it("should handle keys with multiple colons", () => {
      const result = parseImageKey("project:name:img-123");
      expect(result).toEqual({ projectSlug: "project", imageId: "name:img-123" });
    });
  });

  describe("groupKeysByProject", () => {
    it("should group keys by project", () => {
      const keys = [
        "project-a:img-1",
        "project-b:img-2",
        "project-a:img-3",
        "project-b:img-4",
      ];
      const result = groupKeysByProject(keys);
      expect(result.get("project-a")).toEqual(["img-1", "img-3"]);
      expect(result.get("project-b")).toEqual(["img-2", "img-4"]);
    });

    it("should handle empty iterable", () => {
      const result = groupKeysByProject([]);
      expect(result.size).toBe(0);
    });

    it("should handle single key", () => {
      const result = groupKeysByProject(["project:img-1"]);
      expect(result.get("project")).toEqual(["img-1"]);
    });
  });

  describe("sortWorkspaceImages", () => {
    const images: WorkspaceImage[] = [
      {
        id: "1",
        name: "banana.jpg",
        previewUrl: "",
        annotated: false,
        projectSlug: "proj",
        projectName: "Project",
        createdAt: "2024-01-01T00:00:00Z",
      },
      {
        id: "2",
        name: "apple.jpg",
        previewUrl: "",
        annotated: false,
        projectSlug: "proj",
        projectName: "Project",
        createdAt: "2024-01-03T00:00:00Z",
      },
      {
        id: "3",
        name: "cherry.jpg",
        previewUrl: "",
        annotated: false,
        projectSlug: "proj",
        projectName: "Project",
        createdAt: "2024-01-02T00:00:00Z",
      },
    ];

    it("should sort by name", () => {
      const result = sortWorkspaceImages(images, "name");
      expect(result.map((img) => img.name)).toEqual(["apple.jpg", "banana.jpg", "cherry.jpg"]);
    });

    it("should sort by newest", () => {
      const result = sortWorkspaceImages(images, "newest");
      expect(result.map((img) => img.id)).toEqual(["2", "3", "1"]);
    });

    it("should sort by oldest", () => {
      const result = sortWorkspaceImages(images, "oldest");
      expect(result.map((img) => img.id)).toEqual(["1", "3", "2"]);
    });

    it("should not mutate original array", () => {
      const original = [...images];
      sortWorkspaceImages(images, "name");
      expect(images).toEqual(original);
    });

    it("should handle empty array", () => {
      const result = sortWorkspaceImages([], "name");
      expect(result).toEqual([]);
    });

    it("should handle images with null createdAt", () => {
      const imagesWithNull: WorkspaceImage[] = [
        {
          id: "1",
          name: "test.jpg",
          previewUrl: "",
          annotated: false,
          projectSlug: "proj",
          projectName: "Project",
          createdAt: null,
        },
        {
          id: "2",
          name: "test2.jpg",
          previewUrl: "",
          annotated: false,
          projectSlug: "proj",
          projectName: "Project",
          createdAt: "2024-01-01T00:00:00Z",
        },
      ];
      const result = sortWorkspaceImages(imagesWithNull, "newest");
      expect(result.map((img) => img.id)).toEqual(["2", "1"]);
    });
  });

  describe("constants", () => {
    it("should have correct FILTER_ALL value", () => {
      expect(FILTER_ALL).toBe("all");
    });

    it("should have all split labels", () => {
      expect(SPLIT_LABELS).toHaveProperty("train");
      expect(SPLIT_LABELS).toHaveProperty("val");
      expect(SPLIT_LABELS).toHaveProperty("test");
      expect(SPLIT_LABELS).toHaveProperty("unlabeled");
      expect(SPLIT_LABELS).toHaveProperty("unassigned");
    });
  });
});
