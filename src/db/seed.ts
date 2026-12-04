import "dotenv/config";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool, withTransaction } from "./index";
import {
  roles,
  shippingRates,
  shippingZones,
  staffUsers,
  storeSettings,
  warehouses,
  type RolePermissions,
} from "./schema";
import { writeAuditLog } from "../lib/audit";

const DEFAULT_ROLES: Array<{ name: string; permissions: RolePermissions }> = [
  {
    name: "super_admin",
    permissions: {
      "*": ["*"],
    },
  },
  {
    name: "order_manager",
    permissions: {
      orders: ["read", "update", "book_courier", "print"],
      returns: ["read", "create", "approve", "reject", "refund"],
      inventory: ["read", "restock"],
      customers: ["read", "update_risk"],
      wallets: ["read"],
      analytics: ["read"],
    },
  },
  {
    name: "catalog_editor",
    permissions: {
      categories: ["read", "create", "update", "delete"],
      brands: ["read", "create", "update", "delete"],
      products: ["read", "create", "update", "delete", "import", "export"],
      inventory: ["read", "adjust"],
      reviews: ["read", "moderate"],
      cms: ["read", "create", "update", "delete"],
      media: ["upload"],
    },
  },
];

async function seed() {
  console.log("Seeding Headless Single-Tenant E-Commerce Engine...");

  await withTransaction(async (tx) => {
    // 1. Default Warehouse (multi-warehouse ready, v1 single default)
    const [existingWh] = await tx
      .select()
      .from(warehouses)
      .where(eq(warehouses.code, "MAIN"))
      .limit(1);

    if (!existingWh) {
      const [wh] = await tx
        .insert(warehouses)
        .values({
          name: "Main Warehouse",
          code: "MAIN",
          isDefault: true,
          isActive: true,
        })
        .returning();

      if (wh) {
        await writeAuditLog(tx, {
          actorType: "system",
          action: "WAREHOUSE_SEEDED",
          entityType: "warehouse",
          entityId: wh.id,
          afterJson: { name: wh.name, code: wh.code, isDefault: wh.isDefault },
        });
      }
      console.log("  + Seeded default warehouse: MAIN");
    } else {
      console.log("  = Default warehouse MAIN already exists");
    }

    // 2. RBAC Roles
    const roleMap = new Map<string, string>();
    for (const def of DEFAULT_ROLES) {
      const [existingRole] = await tx
        .select()
        .from(roles)
        .where(eq(roles.name, def.name))
        .limit(1);

      if (!existingRole) {
        const [created] = await tx
          .insert(roles)
          .values({
            name: def.name,
            permissionsJson: def.permissions,
          })
          .returning();
        if (created) roleMap.set(def.name, created.id);
        console.log(`  + Seeded role: ${def.name}`);
      } else {
        roleMap.set(def.name, existingRole.id);
        console.log(`  = Role ${def.name} already exists`);
      }
    }

    // 3. Default Super Admin User
    const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
    const adminName = process.env.SEED_ADMIN_NAME ?? "Super Admin";
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin@123456";
    const superAdminRoleId = roleMap.get("super_admin");

    if (!superAdminRoleId) {
      throw new Error("super_admin role missing during seed");
    }

    const [existingAdmin] = await tx
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.email, adminEmail))
      .limit(1);

    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      const [createdAdmin] = await tx
        .insert(staffUsers)
        .values({
          name: adminName,
          email: adminEmail,
          passwordHash,
          roleId: superAdminRoleId,
          isActive: true,
        })
        .returning();

      if (createdAdmin) {
        await writeAuditLog(tx, {
          actorType: "system",
          action: "STAFF_USER_SEEDED",
          entityType: "staff_user",
          entityId: createdAdmin.id,
          afterJson: { email: createdAdmin.email, role: "super_admin" },
        });
      }
      console.log(`  + Seeded super_admin user: ${adminEmail}`);
    } else {
      console.log(`  = Super admin ${adminEmail} already exists`);
    }

    // 4. Default Store Settings Singleton
    const [existingSettings] = await tx
      .select()
      .from(storeSettings)
      .where(eq(storeSettings.singletonKey, "default"))
      .limit(1);

    if (!existingSettings) {
      const [createdSettings] = await tx
        .insert(storeSettings)
        .values({
          singletonKey: "default",
          storeName: "Headless Commerce",
          currencyCode: "BDT",
          currencySymbol: "৳",
          stockReservationMinutes: 15,
          requirePrepaidDeliveryFee: false,
          refundsEnabled: true,
          returnWindowDays: 7,
          coinsPerCurrencyUnit: "0.0100",
          coinRedemptionValue: "1.0000",
          notificationsConfigJson: {
            smsOtpDriver: "console",
            orderConfirmationEnabled: true,
          },
        })
        .returning();

      if (createdSettings) {
        await writeAuditLog(tx, {
          actorType: "system",
          action: "STORE_SETTINGS_SEEDED",
          entityType: "store_settings",
          entityId: createdSettings.id,
          afterJson: {
            storeName: createdSettings.storeName,
            currencyCode: createdSettings.currencyCode,
          },
        });
      }
      console.log("  + Seeded default store_settings");
    } else {
      console.log("  = Default store_settings already exists");
    }

    // 5. Default Shipping Zones & Flat Rates (Bangladesh-friendly defaults)
    const defaultZones = [
      {
        name: "Inside Dhaka",
        regions: ["Dhaka", "Dhaka Metro", "Mirpur", "Dhanmondi", "Gulshan", "Uttara"],
        rateName: "Standard Inside Dhaka",
        baseFee: "70.00",
        freeAboveAmount: "2500.00",
      },
      {
        name: "Outside Dhaka",
        regions: ["Chattogram", "Sylhet", "Rajshahi", "Khulna", "Barishal", "Rangpur", "Mymensingh"],
        rateName: "Standard Outside Dhaka",
        baseFee: "130.00",
        freeAboveAmount: "4000.00",
      },
    ];

    for (const z of defaultZones) {
      const [existingZone] = await tx
        .select()
        .from(shippingZones)
        .where(eq(shippingZones.name, z.name))
        .limit(1);

      if (!existingZone) {
        const [createdZone] = await tx
          .insert(shippingZones)
          .values({
            name: z.name,
            regionsJson: z.regions,
            isActive: true,
          })
          .returning();

        if (createdZone) {
          await tx.insert(shippingRates).values({
            zoneId: createdZone.id,
            name: z.rateName,
            rateType: "flat",
            baseFee: z.baseFee,
            freeAboveAmount: z.freeAboveAmount,
            isActive: true,
          });
        }
        console.log(`  + Seeded shipping zone: ${z.name}`);
      } else {
        console.log(`  = Shipping zone ${z.name} already exists`);
      }
    }
  });

  console.log("Seed completed successfully.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
