import { Supermemory } from "@waynesutton/convex-supermemory";
import { components } from "./_generated/api";
import { env } from "./_generated/server";
import type { Extensions } from "./extensions";

const provider = new Supermemory(components.supermemory);
export const memory: NonNullable<Extensions["memory"]> = {
  configured: () => !!env.SUPERMEMORY_API_KEY?.trim(),
  async sync(ctx, namespace, before, after) {
    if (!after) {
      await provider.deleteNamespace(ctx, { namespace, remote: "namespace" });
      return;
    }
    // Never accept a remote document ID from the browser. Match an app-generated ID.
    const removed = before.filter(f => !after.some(n => n.id === f.id));
    if (removed.length) {
      const docs = await provider.list(ctx, { namespace, limit: 40 });
      for (const doc of docs) {
        if (removed.some(f => f.id === doc.metadata?.fact)) {
          await provider.remove(ctx, { namespace, documentId: doc.id });
        }
      }
    }
    for (const f of after) {
      if (before.some(old => old.id === f.id && old.text === f.text)) continue;
      await provider.add(ctx, { namespace, id: f.id, content: f.text, metadata: { fact: f.id }, taskType: "superrag" });
    }
  },
  async rank(ctx, namespace, question, facts) {
    const { results } = await provider.search(ctx, { namespace, query: question, searchMode: "chunks", limit: 12 });
    // Only use matches as ordering hints. Provider text or deleted facts never reach chat.
    const order = new Set(results.map(hit => hit.metadata?.fact).filter((id): id is string => typeof id === "string"));
    return Array.from(new Set([...order, ...facts.map(f => f.id)]))
      .flatMap(id => facts.filter(f => f.id === id).map(f => f.text)).slice(0, 8);
  },
};
