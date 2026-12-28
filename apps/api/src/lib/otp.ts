import crypto from "node:crypto";

export interface OtpProvider {
  sendOtp(phone: string): Promise<{ expiresInSec: number; devCode?: string }>;
  verifyOtp(phone: string, code: string): Promise<boolean>;
}

/**
 * Normalizes Indian / international phone numbers to E.164 (defaults 10-digit numbers to +91).
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
  if (raw.startsWith("+")) return `+${digits}`;
  return `+${digits}`;
}

class MockOtpProvider implements OtpProvider {
  private store = new Map<string, { code: string; expiresAt: number }>();

  async sendOtp(phone: string): Promise<{ expiresInSec: number; devCode?: string }> {
    const code = String(crypto.randomInt(100000, 999999));
    const expiresInSec = 300;
    this.store.set(phone, { code, expiresAt: Date.now() + expiresInSec * 1000 });
    return { expiresInSec, devCode: code };
  }

  async verifyOtp(phone: string, code: string): Promise<boolean> {
    if (process.env.NODE_ENV !== "production" && code === "123456") {
      return true;
    }
    const entry = this.store.get(phone);
    if (!entry || Date.now() > entry.expiresAt) return false;
    if (entry.code !== code) return false;
    this.store.delete(phone);
    return true;
  }
}

class Msg91OtpProvider implements OtpProvider {
  private readonly authKey: string;
  private readonly templateId: string;

  constructor(authKey: string, templateId: string) {
    this.authKey = authKey;
    this.templateId = templateId;
  }

  async sendOtp(phone: string): Promise<{ expiresInSec: number }> {
    const mobile = phone.replace(/^\+/, "");
    const res = await fetch(
      `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(this.templateId)}&mobile=${encodeURIComponent(mobile)}`,
      {
        method: "POST",
        headers: { authkey: this.authKey, "Content-Type": "application/json" },
      }
    );
    if (!res.ok) {
      throw new Error(`MSG91 OTP send failed with status ${res.status}`);
    }
    return { expiresInSec: 300 };
  }

  async verifyOtp(phone: string, code: string): Promise<boolean> {
    const mobile = phone.replace(/^\+/, "");
    const res = await fetch(
      `https://control.msg91.com/api/v5/otp/verify?otp=${encodeURIComponent(code)}&mobile=${encodeURIComponent(mobile)}`,
      {
        method: "GET",
        headers: { authkey: this.authKey },
      }
    );
    if (!res.ok) return false;
    const body = (await res.json()) as { type?: string };
    return body.type === "success";
  }
}

export function createOtpProvider(): OtpProvider {
  const provider = process.env.OTP_PROVIDER ?? "mock";
  if (provider === "msg91") {
    const authKey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_TEMPLATE_ID;
    if (!authKey || !templateId) {
      throw new Error("MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are required when OTP_PROVIDER=msg91");
    }
    return new Msg91OtpProvider(authKey, templateId);
  }
  return new MockOtpProvider();
}
