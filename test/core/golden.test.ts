import { describe, expect, it } from "vitest";
import golden from "../../shared/golden/ndas.json";
import { splitClauses } from "@/core/clauses";
import { assessNdaDocument } from "@/core/contractGate";
import { createCanary, guardOutboundText } from "@/core/gatekeeper";
import { restore } from "@/core/placeholders";
import { detectInjections } from "@/core/recognize/flags";
import { Masker, maskByRegex, regexMask, replaceEntities } from "@/features/masking/regexMask";

describe("golden NDA set (10 English + 10 Korean)", () => {
  it("contains 10 English and 10 Korean fictional NDAs", () => {
    expect(golden.documents).toHaveLength(20);
    expect(golden.documents.filter((d) => d.lang === "en")).toHaveLength(10);
    expect(golden.documents.filter((d) => d.lang === "ko")).toHaveLength(10);
  });

  it.each(golden.documents.map((d) => [d.id, d] as const))(
    "%s passes the NDA gate and has no false-positive injection flags",
    (_, doc) => {
      const clauses = splitClauses(doc.text);
      expect(detectInjections(clauses)).toEqual([]);
      expect(assessNdaDocument(doc.text, clauses.length).status).toBe("pass");
    },
  );

  it.each(golden.documents.map((d) => [d.id, d] as const))(
    "%s masks all regex-targeted entities (PARTY, CONTACT, ID_NUMBER, ACCOUNT, AMOUNT) deterministically",
    (_, doc) => {
      const { maskedText, map, items } = maskByRegex(doc.text);
      const maskedOriginals = new Map(
        [...map.entries()].map(([ph, orig]) => [orig, items.get(ph)]),
      );

      for (const entity of doc.entities) {
        expect(doc.text).toContain(entity.text);
        if (entity.byRegex) {
          expect(maskedText).not.toContain(entity.text);
          expect(maskedOriginals.get(entity.text)).toEqual({
            type: entity.type,
            source: "pattern",
          });
        } else {
          expect(maskedText).toContain(entity.text);
        }
      }
    },
  );

  it.each(golden.documents.map((d) => [d.id, d] as const))(
    "%s round-trips through restore() and passes Gatekeeper with zero leakage",
    (_, doc) => {
      const masker = new Masker();
      const afterRegex = regexMask(doc.text, masker);
      const modelEntities = doc.entities
        .filter((e) => !e.byRegex)
        .map((e) => ({ type: e.type, text: e.text }));
      const maskedText = replaceEntities(afterRegex, modelEntities, masker);

      for (const entity of doc.entities) {
        expect(maskedText).not.toContain(entity.text);
      }

      // Restore puts back the exact original text.
      expect(restore(maskedText, masker.map)).toBe(doc.text);

      // Gatekeeper allows the masked text and preserves all [TYPE_N] placeholders.
      const canary = createCanary();
      const guarded = guardOutboundText(maskedText, masker.map.values(), canary, 4096);
      expect(guarded.allowed).toBe(true);
      expect(guarded.canaryHits).toBe(0);
      expect(restore(guarded.safeText, masker.map)).toBe(doc.text);

      // If a raw entity leaks into an outbound snippet, Gatekeeper scrubs it.
      const leakedParty = doc.entities.find((e) => e.type === "PARTY")!.text;
      const scrubbed = guardOutboundText(`Leaked: ${leakedParty}`, masker.map.values(), canary);
      expect(scrubbed.allowed).toBe(true);
      expect(scrubbed.safeText).not.toContain(leakedParty);
    },
  );
});
