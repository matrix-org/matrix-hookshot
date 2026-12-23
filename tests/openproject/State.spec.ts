import { describe, expect, it } from "vitest";
import { workPackageToCacheState } from "../../src/openproject/State";
import { WORK_PACKAGE } from "./WorkPackageFixtures";

describe("OpenProject work-package cache state", () => {
  it("keeps the revision and normalized milestone date", () => {
    const workPackage = {
      ...WORK_PACKAGE,
      date: "2026-09-30",
    };

    expect(workPackageToCacheState(workPackage)).toMatchObject({
      lockVersion: workPackage.lockVersion,
      date: workPackage.date,
    });
  });
});
