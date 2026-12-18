import { expect, test } from "bun:test";
import { browser, createTestServer, joinByInvitation, seedOrg, signUp } from "./harness";

// Two synthetic 1×1 PNGs, with different colors.
const teal = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGMw6agEAAIpATaXaP1eAAAAAElFTkSuQmCC";
const gold = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4sCEQAASFAfIy16Y+AAAAAElFTkSuQmCC";

test("agent editors can set, replace and remove a workspace-scoped photo", async () => {
  const server = await createTestServer({ env: { ALLOW_SIGNUP: "true" } });
  try {
    const owner = browser(server);
    await signUp(owner, "owner@example.com");
    const { orgId, agentId } = await seedOrg(owner);
    const org = `/api/app/organizations/${orgId}`;
    const path = `${org}/agents/${agentId}`;
    const avatar = `${path}/avatar`;
    const editor = await joinByInvitation(server, owner, orgId, "editor@example.com");
    const viewer = await joinByInvitation(server, owner, orgId, "viewer@example.com");
    const other = browser(server);
    await signUp(other, "outsider@example.com");
    const { orgId: otherOrg } = await seedOrg(other);
    const { user } = (await (await editor("/api/app/me")).json()) as { user: { id: string } };

    const put = (by: typeof owner, imageBase64: string, url = avatar, contentType = "image/png") =>
      by(url, { method: "PUT", json: { imageBase64, contentType } });
    const remove = (by: typeof owner) => by(avatar, { method: "DELETE" });
    const list = async () => {
      const { agents } = (await (await viewer(`${org}/agents`)).json()) as {
        agents: { id: string; appearance: unknown; avatarUrl: string | null }[];
      };
      return agents.find((agent) => agent.id === agentId);
    };

    expect(await list()).toMatchObject({ avatarUrl: null });
    const appearance = { color: "teal", eyes: "round", accessory: "hat" };
    expect(
      (
        await owner(path, {
          method: "PATCH",
          json: { editors: { userIds: [user.id], roleIds: [] }, appearance },
        })
      ).status,
    ).toBe(200);
    expect((await put(viewer, teal)).status).toBe(403);
    expect((await remove(viewer)).status).toBe(403);
    expect((await put(other, teal)).status).toBe(403);
    expect((await put(other, teal, avatar.replace(orgId, otherOrg))).status).toBe(404);

    const saved = await put(editor, teal);
    expect(saved.status).toBe(200);
    const { avatarUrl: first } = (await saved.json()) as { avatarUrl: string };
    expect(await list()).toMatchObject({ avatarUrl: first, appearance });
    expect(await (await editor(path)).json()).toMatchObject({ avatarUrl: first, appearance });
    const file = await viewer(first);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await file.arrayBuffer()).toString("base64")).toBe(teal);
    expect((await other(first)).status).toBe(404);

    expect((await put(editor, teal, avatar, "image/jpeg")).status).toBe(400);
    expect((await put(editor, Buffer.alloc(2 * 1024 * 1024 + 1).toString("base64"))).status).toBe(400);
    expect(await list()).toMatchObject({ avatarUrl: first });
    const replaced = await put(editor, gold);
    expect(replaced.status).toBe(200);
    const { avatarUrl: second } = (await replaced.json()) as { avatarUrl: string };
    expect(second).not.toBe(first);
    expect((await viewer(first)).status).toBe(404);
    expect(await list()).toMatchObject({ avatarUrl: second, appearance });
    expect((await remove(editor)).status).toBe(204);
    expect((await viewer(second)).status).toBe(404);
    expect(await list()).toMatchObject({ avatarUrl: null, appearance });
  } finally {
    await server.close();
  }
});
