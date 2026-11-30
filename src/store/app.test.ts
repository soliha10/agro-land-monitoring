import { ACCOUNTS, DEMO_LOGIN, DEMO_PASSWORD } from "@/data/accounts";
import { getWorld } from "@/data/world";
import { useApp } from "./app";

const run = (seconds: number) => {
  for (let t = 0; t < seconds * 10; t++) useApp.getState().tick(0.1);
};

describe("workflow store", () => {
  beforeEach(() => {
    useApp.getState().reset();
    useApp.getState().login(DEMO_LOGIN, ACCOUNTS[0].email, DEMO_PASSWORD);
  });

  it("rejects a wrong password", () => {
    useApp.getState().logout();
    expect(useApp.getState().login(DEMO_LOGIN, ACCOUNTS[0].email, "nope")).toBe(false);
    expect(useApp.getState().user).toBeNull();
  });

  it("runs a signal from the AI sign to the hand-over", () => {
    const app = useApp.getState();
    expect(app.signals["SIG-101"].status).toBe("NEW");
    const mid = app.planSurvey(["SIG-101"])!;
    expect(useApp.getState().signals["SIG-101"].status).toBe("SURVEY_PLANNED");
    useApp.getState().startMission(mid);
    run(120);
    const m = useApp.getState().missions.find((x) => x.id === mid)!;
    expect(m.status).toBe("PUBLISHED");
    expect(useApp.getState().signals["SIG-101"].status).toBe("SURVEYED");
    useApp.getState().decide("SIG-101", "CONFIRMED", "ok");
    useApp.getState().send("SIG-101");
    const st = useApp.getState().signals["SIG-101"];
    expect(st.status).toBe("SENT");
    expect(st.history.map((h) => h.status)).toEqual(["NEW", "SURVEY_PLANNED", "SURVEYED", "CONFIRMED", "SENT"]);
    expect(st.history.at(-1)?.actor).toBe(ACCOUNTS[0].name);
  });

  it("flies one mission at a time", () => {
    const a = useApp.getState().planSurvey(["SIG-101"])!;
    const b = useApp.getState().planSurvey(["SIG-201"])!;
    useApp.getState().startMission(a);
    useApp.getState().startMission(b);
    const ms = useApp.getState().missions;
    expect(ms.find((m) => m.id === a)?.status).toBe("PREFLIGHT");
    expect(ms.find((m) => m.id === b)?.status).toBe("PLANNED");
  });

  it("issues portal data at once when a fresh survey covers the parcel, else creates a flight task", () => {
    const w = getWorld();
    const fresh = useApp.getState().missions.find((m) => m.status === "PUBLISHED" && Date.now() - Date.parse(m.finishedAt!) < 30 * 86_400_000)!;
    const covered = w.parcels.find((p) => {
      const [x, y] = [(p.rect.x0 + p.rect.x1) / 2, (p.rect.y0 + p.rect.y1) / 2];
      return x > fresh.rect.x0 && x < fresh.rect.x1 && y > fresh.rect.y0 && y < fresh.rect.y1;
    })!;
    expect(useApp.getState().createRequest(covered.id, "ORTHO").status).toBe("READY");

    const far = w.parcels.find((p) => p.id === w.signals.find((s) => s.id === "SIG-101")!.parcelId)!;
    const req = useApp.getState().createRequest(far.id, "ORTHO");
    expect(req.status).toBe("FLIGHT_TASK");
    useApp.getState().startMission(req.missionId!);
    run(120);
    expect(useApp.getState().requests.find((r) => r.id === req.id)?.status).toBe("READY");
  });
});
