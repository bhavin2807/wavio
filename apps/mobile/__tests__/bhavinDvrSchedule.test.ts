import {
  buildCustomDvrWindow,
  describeCustomDvrWindow,
  MAX_DVR_DURATION_MIN,
  MAX_DVR_LEAD_MIN,
} from "@/services/bhavinDvrSchedule";

describe("bhavin custom-time DVR window", () => {
  const NOW = 1_700_000_000;

  it("builds a start and stop time from minutes", () => {
    expect(
      buildCustomDvrWindow({ nowSec: NOW, startInMin: 15, durationMin: 60 }),
    ).toEqual({ startTs: NOW + 900, stopTs: NOW + 900 + 3600 });
    expect(
      buildCustomDvrWindow({ nowSec: NOW, startInMin: 0, durationMin: 30 }),
    ).toEqual({ startTs: NOW, stopTs: NOW + 1800 });
  });

  it("rounds fractional minutes and rejects bad ranges", () => {
    expect(
      buildCustomDvrWindow({ nowSec: NOW, startInMin: 5.6, durationMin: 59.4 }),
    ).toEqual({ startTs: NOW + 360, stopTs: NOW + 360 + 3540 });
    expect(
      buildCustomDvrWindow({ nowSec: NOW, startInMin: -1, durationMin: 60 }),
    ).toBeNull();
    expect(
      buildCustomDvrWindow({ nowSec: NOW, startInMin: 5, durationMin: 0 }),
    ).toBeNull();
    expect(
      buildCustomDvrWindow({
        nowSec: NOW,
        startInMin: MAX_DVR_LEAD_MIN + 1,
        durationMin: 60,
      }),
    ).toBeNull();
    expect(
      buildCustomDvrWindow({
        nowSec: NOW,
        startInMin: 5,
        durationMin: MAX_DVR_DURATION_MIN + 1,
      }),
    ).toBeNull();
    expect(
      buildCustomDvrWindow({
        nowSec: NOW,
        startInMin: Number.NaN,
        durationMin: 60,
      }),
    ).toBeNull();
  });

  it("describes the window as local start and end time", () => {
    const text = describeCustomDvrWindow({
      startTs: NOW,
      stopTs: NOW + 3600,
    });
    expect(text).toContain("–");
  });
});
