import crypto from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, ne } from "drizzle-orm";
import { db, withTransaction } from "@/db";
import { roles, staffSessions, staffUsers, type RolePermissions } from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { getEnv } from "@/lib/env";
import { buildOtpAuthUri, generateBase32Secret, verifyTotpCode } from "./totp";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const DUMMY_BCRYPT_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";
const usedTotpSteps = new Map<string, number>();

function getTotpEncryptionKey(): Buffer {
  return crypto.createHash("sha256").update(getEnv().CSRF_SECRET).digest();
}

function encryptTotpSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getTotpEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptTotpSecret(stored: string): string {
  if (!stored.startsWith("enc:v1:")) return stored;
  const [, , ivHex, tagHex, dataHex] = stored.split(":");
  if (!ivHex || !tagHex || !dataHex) return stored;
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getTotpEncryptionKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

function assertTotpNotReplayed(staffUserId: string, secret: string, code: string): void {
  const plainSecret = decryptTotpSecret(secret);
  if (!verifyTotpCode(plainSecret, code)) {
    throw new AppError("Invalid 2FA verification code", 401, "INVALID_TOTP");
  }
  const currentStep = Math.floor(Date.now() / 30_000);
  const lastStep = usedTotpSteps.get(staffUserId);
  if (lastStep !== undefined && currentStep <= lastStep) {
    throw new AppError(
      "This 2FA code was already used. Wait for the next code.",
      401,
      "TOTP_REPLAYED"
    );
  }
  usedTotpSteps.set(staffUserId, currentStep);
}

export interface AuthenticatedAdmin {
  sessionId: string;
  csrfToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    totpEnabled: boolean;
    roleId: string;
    roleName: string;
    permissions: RolePermissions;
  };
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function hasPermission(
  permissions: RolePermissions,
  resource: string,
  action: string
): boolean {
  const wildcard = permissions["*"];
  if (wildcard && (wildcard.includes("*") || wildcard.includes(action))) {
    return true;
  }
  const resourceActions = permissions[resource];
  if (!resourceActions) return false;
  return resourceActions.includes("*") || resourceActions.includes(action);
}

export async function loginStaff(input: {
  email: string;
  password: string;
  totpCode?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<
  | { requires2fa: true }
  | {
      requires2fa: false;
      rawSessionToken: string;
      csrfToken: string;
      expiresAt: Date;
      user: AuthenticatedAdmin["user"];
    }
> {
  const email = input.email.trim().toLowerCase();

  const rows = await db
    .select({
      user: staffUsers,
      role: roles,
    })
    .from(staffUsers)
    .innerJoin(roles, eq(staffUsers.roleId, roles.id))
    .where(eq(staffUsers.email, email))
    .limit(1);

  const record = rows[0];
  if (!record || !record.user.isActive) {
    await bcrypt.compare(input.password, DUMMY_BCRYPT_HASH);
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  const validPassword = await bcrypt.compare(input.password, record.user.passwordHash);
  if (!validPassword) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  if (record.user.totpEnabled && record.user.totpSecret) {
    if (!input.totpCode) {
      return { requires2fa: true };
    }
    assertTotpNotReplayed(record.user.id, record.user.totpSecret, input.totpCode);
  }

  const rawSessionToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawSessionToken);
  const csrfToken = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await withTransaction(async (tx) => {
    await tx.insert(staffSessions).values({
      staffUserId: record.user.id,
      tokenHash,
      csrfToken,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      expiresAt,
    });

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: record.user.id,
      action: "STAFF_LOGIN",
      entityType: "staff_user",
      entityId: record.user.id,
      afterJson: { email: record.user.email, role: record.role.name },
      ipAddress: input.ipAddress ?? null,
    });
  });

  return {
    requires2fa: false,
    rawSessionToken,
    csrfToken,
    expiresAt,
    user: {
      id: record.user.id,
      name: record.user.name,
      email: record.user.email,
      totpEnabled: record.user.totpEnabled,
      roleId: record.role.id,
      roleName: record.role.name,
      permissions: record.role.permissionsJson,
    },
  };
}

export async function getStaffSession(
  rawSessionToken: string | undefined
): Promise<AuthenticatedAdmin | null> {
  if (!rawSessionToken) return null;
  const tokenHash = hashToken(rawSessionToken);

  const rows = await db
    .select({
      session: staffSessions,
      user: staffUsers,
      role: roles,
    })
    .from(staffSessions)
    .innerJoin(staffUsers, eq(staffSessions.staffUserId, staffUsers.id))
    .innerJoin(roles, eq(staffUsers.roleId, roles.id))
    .where(
      and(
        eq(staffSessions.tokenHash, tokenHash),
        gt(staffSessions.expiresAt, new Date()),
        eq(staffUsers.isActive, true)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  return {
    sessionId: row.session.id,
    csrfToken: row.session.csrfToken,
    user: {
      id: row.user.id,
      name: row.user.name,
      email: row.user.email,
      totpEnabled: row.user.totpEnabled,
      roleId: row.role.id,
      roleName: row.role.name,
      permissions: row.role.permissionsJson,
    },
  };
}

export async function logoutStaff(
  rawSessionToken: string | undefined,
  ipAddress?: string
): Promise<void> {
  if (!rawSessionToken) return;
  const tokenHash = hashToken(rawSessionToken);

  await withTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(staffSessions)
      .where(eq(staffSessions.tokenHash, tokenHash))
      .returning();

    if (deleted) {
      await writeAuditLog(tx, {
        actorType: "staff",
        actorId: deleted.staffUserId,
        action: "STAFF_LOGOUT",
        entityType: "staff_user",
        entityId: deleted.staffUserId,
        ipAddress: ipAddress ?? null,
      });
    }
  });
}

export async function initiateStaffTotpSetup(
  staffUserId: string,
  email: string
): Promise<{ secret: string; otpauthUri: string }> {
  const [existing] = await db
    .select({ totpEnabled: staffUsers.totpEnabled })
    .from(staffUsers)
    .where(eq(staffUsers.id, staffUserId))
    .limit(1);
  if (existing?.totpEnabled) {
    throw new AppError(
      "Disable existing 2FA before re-initializing a new secret",
      400,
      "TOTP_ALREADY_ENABLED"
    );
  }

  const secret = generateBase32Secret();
  await db
    .update(staffUsers)
    .set({
      totpSecret: encryptTotpSecret(secret),
      totpEnabled: false,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, staffUserId));

  return {
    secret,
    otpauthUri: buildOtpAuthUri(email, secret),
  };
}

export async function enableStaffTotp(
  staffUserId: string,
  code: string,
  ipAddress?: string,
  currentSessionId?: string
): Promise<void> {
  await withTransaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.id, staffUserId))
      .limit(1);

    if (!user || !user.totpSecret) {
      throw new AppError("2FA setup has not been initiated", 400, "TOTP_NOT_INITIATED");
    }

    assertTotpNotReplayed(staffUserId, user.totpSecret, code);

    await tx
      .update(staffUsers)
      .set({ totpEnabled: true, updatedAt: new Date() })
      .where(eq(staffUsers.id, staffUserId));

    if (currentSessionId) {
      await tx
        .delete(staffSessions)
        .where(
          and(
            eq(staffSessions.staffUserId, staffUserId),
            ne(staffSessions.id, currentSessionId)
          )
        );
    }

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: staffUserId,
      action: "STAFF_2FA_ENABLED",
      entityType: "staff_user",
      entityId: staffUserId,
      afterJson: { totpEnabled: true },
      ipAddress: ipAddress ?? null,
    });
  });
}

export async function disableStaffTotp(
  staffUserId: string,
  verification: { password?: string; code?: string },
  ipAddress?: string,
  currentSessionId?: string
): Promise<void> {
  await withTransaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.id, staffUserId))
      .limit(1);
    if (!user) throw new AppError("Staff user not found", 404, "NOT_FOUND");

    let verified = false;
    if (verification.password) {
      verified = await bcrypt.compare(verification.password, user.passwordHash);
    } else if (verification.code && user.totpSecret) {
      verified = verifyTotpCode(decryptTotpSecret(user.totpSecret), verification.code);
    }

    if (!verified) {
      throw new AppError(
        "Current password or valid 2FA code is required to disable 2FA",
        401,
        "REAUTH_REQUIRED"
      );
    }

    await tx
      .update(staffUsers)
      .set({ totpEnabled: false, totpSecret: null, updatedAt: new Date() })
      .where(eq(staffUsers.id, staffUserId));

    if (currentSessionId) {
      await tx
        .delete(staffSessions)
        .where(
          and(
            eq(staffSessions.staffUserId, staffUserId),
            ne(staffSessions.id, currentSessionId)
          )
        );
    }

    await writeAuditLog(tx, {
      actorType: "staff",
      actorId: staffUserId,
      action: "STAFF_2FA_DISABLED",
      entityType: "staff_user",
      entityId: staffUserId,
      afterJson: { totpEnabled: false },
      ipAddress: ipAddress ?? null,
    });
  });
}
