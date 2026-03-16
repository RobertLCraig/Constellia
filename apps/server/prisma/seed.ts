/**
 * Database seed script — development only.
 * Creates: 1 admin user, 1 sample Community, 3 channels, 10 sample messages.
 *
 * Run: pnpm --filter @constellia/server prisma:seed
 * (Also runs automatically on first startup in docker-compose.dev.yml)
 */

import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

const adminEmail = process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
const adminPassword = process.env["SEED_ADMIN_PASSWORD"] ?? "dev-password-123";
const adminUsername = process.env["SEED_ADMIN_USERNAME"] ?? "admin";

async function main(): Promise<void> {
  console.log("🌱 Seeding database...");

  // Admin user
  const passwordHash = await argon2.hash(adminPassword);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      username: adminUsername,
      display_name: "Admin",
      password_hash: passwordHash,
      email_verified: true,
      consent_given_at: new Date(),
      locale: "en-GB",
      timezone: "UTC",
      preferences: {
        create: {
          theme: "dark",
          font_family: "system",
          font_size: "medium",
          reduced_motion: false,
          notifications_enabled: true,
        },
      },
    },
  });

  console.log(`✓ Admin user: ${admin.email} (password: ${adminPassword})`);

  // Sample community
  const community = await prisma.community.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      name: "Constellia Community",
      description: "The default sample community for development.",
      owner_id: admin.id,
    },
  });

  console.log(`✓ Community: ${community.name}`);

  // Add admin as owner member
  await prisma.communityMember.upsert({
    where: {
      community_id_user_id: {
        community_id: community.id,
        user_id: admin.id,
      },
    },
    update: {},
    create: {
      community_id: community.id,
      user_id: admin.id,
      role: "owner",
    },
  });

  // Channels
  const channels = await Promise.all([
    prisma.channel.upsert({
      where: { id: "00000000-0000-0000-0000-000000000010" },
      update: {},
      create: {
        id: "00000000-0000-0000-0000-000000000010",
        community_id: community.id,
        name: "general",
        type: "text",
        sort_order: 0,
      },
    }),
    prisma.channel.upsert({
      where: { id: "00000000-0000-0000-0000-000000000011" },
      update: {},
      create: {
        id: "00000000-0000-0000-0000-000000000011",
        community_id: community.id,
        name: "announcements",
        type: "text",
        sort_order: 1,
      },
    }),
    prisma.channel.upsert({
      where: { id: "00000000-0000-0000-0000-000000000012" },
      update: {},
      create: {
        id: "00000000-0000-0000-0000-000000000012",
        community_id: community.id,
        name: "off-topic",
        type: "text",
        sort_order: 2,
      },
    }),
  ]);

  console.log(`✓ Channels: ${channels.map((c) => c.name).join(", ")}`);

  // Sample messages in #general
  const generalChannel = channels[0];
  if (!generalChannel) throw new Error("general channel not created");

  const sampleMessages = [
    "Welcome to Constellia! 👋",
    "This is the development seed data.",
    "Feel free to explore the UI and API.",
    "Real-time messaging is powered by WebSocket + Redis pub/sub.",
    "All timestamps are stored in UTC.",
    "Privacy by design — GDPR compliant from day one.",
    "E2E encryption is coming in Phase 6 (Signal Protocol).",
    "The codebase uses 'community' as the internal entity name.",
    "Run `make dev` to start the development stack.",
    "Check README.md and docs/ for documentation.",
  ];

  for (const [i, content] of sampleMessages.entries()) {
    await prisma.message.upsert({
      where: { id: `00000000-0000-0000-0000-0000000000${String(i + 20).padStart(2, "0")}` },
      update: {},
      create: {
        id: `00000000-0000-0000-0000-0000000000${String(i + 20).padStart(2, "0")}`,
        channel_id: generalChannel.id,
        author_id: admin.id,
        content,
        content_encrypted: false,
      },
    });
  }

  console.log(`✓ Seeded ${sampleMessages.length} messages in #general`);
  console.log("✅ Seed complete.");
  console.log(`\nOpen: http://localhost:3000`);
  console.log(`Login: ${adminEmail} / ${adminPassword}`);
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
