// Payment provider seam. Today only the simulated provider exists (test mode).
// A real crypto gateway plugs in by implementing PaymentProvider and switching getPaymentProvider().
// Rule: never ask for, receive or store a customer's private keys or seed phrases.
import { PAYMENT_METHODS, type PaymentMethodKey } from "./catalog";

export type PaymentIntent = {
  method: PaymentMethodKey;
  network: string;
  cryptoAmount: string;
  address: string;
  expiresAt: string;
  isTest: boolean;
};

export interface PaymentProvider {
  readonly testMode: boolean;
  createIntent(input: { orderNumber: string; amountUsd: number; method: PaymentMethodKey }): Promise<PaymentIntent>;
}

// Fixed illustrative rates: simulated data only, not market prices.
const SIMULATED_USD_RATES: Record<PaymentMethodKey, number> = {
  USDT: 1,
  USDC: 1,
  BTC: 95000,
  ETH: 3400,
  LTC: 100,
  SOL: 180,
};
const PAYMENT_WINDOW_MS = 30 * 60 * 1000;

const simulatedProvider: PaymentProvider = {
  testMode: true,
  async createIntent({ orderNumber, amountUsd, method }) {
    const meta = PAYMENT_METHODS.find((m) => m.key === method)!;
    const rate = SIMULATED_USD_RATES[method];
    const decimals = rate === 1 ? 2 : 6;
    return {
      method,
      network: meta.network,
      cryptoAmount: `${(amountUsd / rate).toFixed(decimals)} ${method}`,
      address: `TEST-${method}-${orderNumber}-DO-NOT-SEND-FUNDS`,
      expiresAt: new Date(Date.now() + PAYMENT_WINDOW_MS).toISOString(),
      isTest: true,
    };
  },
};

export function getPaymentProvider(): PaymentProvider {
  return simulatedProvider;
}
