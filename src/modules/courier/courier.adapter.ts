import crypto from "crypto";

export interface CourierBookingRequest {
  orderNumber: string;
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  codAmount: string;
  itemSummary: string;
}

export interface CourierBookingResponse {
  trackingCode: string;
  courierStatus: string;
  estimatedDeliveryCost: string;
  rawPayload: Record<string, unknown>;
}

export interface CourierProviderAdapter {
  readonly providerKey: string;
  bookShipment(req: CourierBookingRequest): Promise<CourierBookingResponse>;
}

class MockCourierAdapter implements CourierProviderAdapter {
  readonly providerKey: string;
  private readonly prefix: string;

  constructor(providerKey: string, prefix: string) {
    this.providerKey = providerKey;
    this.prefix = prefix;
  }

  async bookShipment(req: CourierBookingRequest): Promise<CourierBookingResponse> {
    const trackingCode = `${this.prefix}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    return {
      trackingCode,
      courierStatus: "booked",
      estimatedDeliveryCost: "70.00",
      rawPayload: {
        mock: true,
        provider: this.providerKey,
        orderNumber: req.orderNumber,
        trackingCode,
        codAmount: req.codAmount,
        bookedAt: new Date().toISOString(),
      },
    };
  }
}

const ADAPTERS: Record<string, CourierProviderAdapter> = {
  steadfast: new MockCourierAdapter("steadfast", "SF"),
  pathao: new MockCourierAdapter("pathao", "PT"),
  redx: new MockCourierAdapter("redx", "RX"),
  mock: new MockCourierAdapter("mock", "MK"),
};

export function getCourierAdapter(providerKey: string): CourierProviderAdapter {
  const key = providerKey.toLowerCase().trim();
  return ADAPTERS[key] ?? ADAPTERS.mock!;
}

export function listAvailableCourierProviders(): string[] {
  return Object.keys(ADAPTERS);
}
