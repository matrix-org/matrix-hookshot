import { describe, it, expect } from "vitest";
import {
  generateJiraWebLinkFromIssue,
  generateJiraWebLinkFromVersion,
} from "../../src/jira";

describe("Jira", () => {
  describe("Utils", () => {
    it("processes a jira issue into a URL", () => {
      expect(
        generateJiraWebLinkFromIssue({
          self: "https://my-test-jira/",
          key: "TEST-111",
        }),
      ).toBe("https://my-test-jira/browse/TEST-111");
    });

    it("processes a jira issue into a URL with a port", () => {
      expect(
        generateJiraWebLinkFromIssue({
          self: "https://my-test-jira:9995/",
          key: "TEST-111",
        }),
      ).toBe("https://my-test-jira:9995/browse/TEST-111");
    });

    it("processes a jira issue into a URL with a port and a version", () => {
      expect(
        generateJiraWebLinkFromVersion({
          self: "https://my-test-jira:9995/",
          description: "foo",
          name: "bar",
          projectId: "TEST-111",
          id: "v1.0.0",
        }),
      ).toBe("https://my-test-jira:9995/projects/TEST-111/versions/v1.0.0");
    });

    it("strips the API path from a jira issue self URL", () => {
      expect(
        generateJiraWebLinkFromIssue({
          self: "https://example.atlassian.net/rest/api/2/issue/10001",
          key: "TEST-1",
        }),
      ).toBe("https://example.atlassian.net/browse/TEST-1");
    });

    it("throws on a jira issue with a hostless self URL", () => {
      expect(() =>
        generateJiraWebLinkFromIssue({
          self: "mailto:someone@example.com",
          key: "TEST-1",
        }),
      ).toThrow();
      expect(() =>
        generateJiraWebLinkFromIssue({
          self: "data:text/plain,hi",
          key: "TEST-1",
        }),
      ).toThrow();
    });

    it("throws on a jira issue with an unparseable self URL", () => {
      expect(() =>
        generateJiraWebLinkFromIssue({
          self: "not a url",
          key: "TEST-1",
        }),
      ).toThrow();
    });

    it("strips the API path from a jira version self URL", () => {
      expect(
        generateJiraWebLinkFromVersion({
          self: "https://example.atlassian.net/rest/api/2/version/10001",
          description: "foo",
          name: "bar",
          projectId: "TEST-111",
          id: "v1.0.0",
        }),
      ).toBe("https://example.atlassian.net/projects/TEST-111/versions/v1.0.0");
    });

    it("throws on a jira version with an unparseable self URL", () => {
      expect(() =>
        generateJiraWebLinkFromVersion({
          self: "not a url",
          description: "foo",
          name: "bar",
          projectId: "TEST-111",
          id: "v1.0.0",
        }),
      ).toThrow();
    });

    it("throws on a jira version with a hostless self URL", () => {
      expect(() =>
        generateJiraWebLinkFromVersion({
          self: "mailto:someone@example.com",
          description: "foo",
          name: "bar",
          projectId: "TEST-111",
          id: "v1.0.0",
        }),
      ).toThrow();
    });
  });
});
