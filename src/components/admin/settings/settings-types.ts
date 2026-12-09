export interface ExtendedSettingsConfig {
  contact?: {
    supportPhone?: string;
    supportEmail?: string;
    storeAddress?: string;
    websiteUrl?: string;
    taxId?: string;
  };
  notifications?: {
    smsOrderConfirmed?: boolean;
    smsShipped?: boolean;
    smsDelivered?: boolean;
    smsReturnResolved?: boolean;
    lowStockAlertEmail?: string;
  };
  payments?: {
    codEnabled?: boolean;
    bkashEnabled?: boolean;
    nagadEnabled?: boolean;
    cardEnabled?: boolean;
    maxCodAmount?: string;
    minOrderAmount?: string;
  };
  couriers?: {
    defaultCourier?: "steadfast" | "pathao" | "redx" | "mock";
    pickupAddress?: string;
    steadfastKey?: string;
    pathaoStoreId?: string;
    redxToken?: string;
  };
  tax?: {
    vatRatePct?: string;
    vatInclusive?: boolean;
    orderPrefix?: string;
  };
  storefront?: {
    facebookPixelId?: string;
    gtmId?: string;
    defaultSeoTitle?: string;
    maintenanceMode?: boolean;
    maintenanceMessage?: string;
  };
}

export interface StoreSettings {
  storeName: string;
  currencyCode: string;
  currencySymbol: string;
  stockReservationMinutes: number;
  requirePrepaidDeliveryFee: boolean;
  refundsEnabled: boolean;
  returnWindowDays: number;
  coinsPerCurrencyUnit: string;
  coinRedemptionValue: string;
  notificationsConfigJson?: ExtendedSettingsConfig;
}

export interface ShippingRateRow {
  id: string;
  name: string;
  rateType: "flat" | "weight_based";
  baseFee: string;
  perKgFee: string | null;
  freeAboveAmount: string | null;
  isActive: boolean;
}

export interface ShippingZoneRow {
  id: string;
  name: string;
  regionsJson: string[];
  isActive: boolean;
  rates: ShippingRateRow[];
}
