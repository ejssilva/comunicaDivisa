import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

describe("meeting validation", () => {
  it("rejects an end time that is before the start time", async () => {
    const ctx: TrpcContext = {
      user: {
        id: 7,
        openId: "validation-user",
        name: "Servidor de Teste",
        email: "teste@divisanova.mg.gov.br",
        loginMethod: "test",
        role: "user",
        departmentId: null,
        jobTitle: null,
        avatarUrl: null,
        isActive: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      },
      req: {} as TrpcContext["req"],
      res: {} as TrpcContext["res"],
    };

    const caller = appRouter.createCaller(ctx);
    await expect(caller.meeting.create({
      title: "Reunião inválida",
      description: "",
      startAt: new Date("2026-08-26T14:00:00Z"),
      endAt: new Date("2026-08-26T13:00:00Z"),
      participantIds: [],
    })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
