import { describe, expect, it } from "vitest";
import { mapHotmartStatus, parseHotmartBody } from "./hotmart";

describe("Hotmart", () => {
  it("traduz os eventos de assinatura", () => {
    expect(mapHotmartStatus("PURCHASE_APPROVED", "")).toBe("active");
    expect(mapHotmartStatus("PURCHASE_COMPLETE", "")).toBe("active");
    expect(mapHotmartStatus("SUBSCRIPTION_CANCELLATION", "ACTIVE")).toBe("canceled");
    expect(mapHotmartStatus("PURCHASE_REFUNDED", "")).toBe("canceled");
    expect(mapHotmartStatus("PURCHASE_CHARGEBACK", "")).toBe("canceled");
    expect(mapHotmartStatus("PURCHASE_DELAYED", "")).toBe("past_due");
    expect(mapHotmartStatus("", "approved")).toBe("active");
    expect(mapHotmartStatus("PURCHASE_BILLET_PRINTED", "")).toBeNull();
  });

  it("lê o e-mail do comprador no JSON novo e no formulário antigo", () => {
    const modern = parseHotmartBody({
      id: "evt-1",
      event: "PURCHASE_APPROVED",
      data: { buyer: { email: "Loja@Exemplo.com" }, subscription: { subscriber: { code: "SUB1" } } },
    });
    expect(modern.email).toBe("loja@exemplo.com");
    expect(modern.subscriberCode).toBe("SUB1");
    expect(modern.nextStatus).toBe("active");

    const legacy = parseHotmartBody({
      hottok: "segredo",
      email: "loja@exemplo.com",
      status: "canceled",
    });
    expect(legacy.email).toBe("loja@exemplo.com");
    expect(legacy.nextStatus).toBe("canceled");
  });
});
