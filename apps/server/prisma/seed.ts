/**
 * Database seed script — development only.
 * Creates: WoW guild server demo with multiple users, channels, and messages.
 *
 * Run: pnpm --filter @constellia/server prisma:seed
 * (Also runs automatically on first startup in docker-compose.dev.yml)
 */

import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

const adminEmail = process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
const adminPassword = process.env["SEED_ADMIN_PASSWORD"] ?? "dev-password-123";

interface GuildMember {
  username: string;
  displayName: string;
  email: string;
}

async function main(): Promise<void> {
  console.log("🌱 Seeding WoW Guild demo server...");

  // Create guild members
  const guildMembers: GuildMember[] = [
    { username: "thrallmaster", displayName: "Thrallmaster", email: "thrall@example.com" },
    { username: "lightbringer", displayName: "Lightbringer", email: "light@example.com" },
    { username: "shadowassassin", displayName: "ShadowAssassin", email: "shadow@example.com" },
    { username: "frostmage", displayName: "Frostmage", email: "frost@example.com" },
    { username: "holypriest", displayName: "HolyPriest", email: "holy@example.com" },
    { username: "wildshaman", displayName: "WildShaman", email: "wild@example.com" },
  ];

  const users = await Promise.all(
    guildMembers.map(async (member) => {
      const passwordHash = await argon2.hash("password123");
      return prisma.user.upsert({
        where: { email: member.email },
        update: {},
        create: {
          email: member.email,
          username: member.username,
          display_name: member.displayName,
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
    })
  );

  // Admin user
  const passwordHash = await argon2.hash(adminPassword);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      username: "guildmaster",
      display_name: "Guild Master",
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

  console.log(`✓ Created ${users.length + 1} guild members`);
  console.log(`  Guild Master: ${admin.email} (password: ${adminPassword})`);

  // Create WoW guild community
  const community = await prisma.community.upsert({
    where: { id: "wow-guild-00001" },
    update: {},
    create: {
      id: "wow-guild-00001",
      name: "Eternal Kingdom",
      description: "A legendary World of Warcraft guild | Raiding Wed/Fri/Sun 19:30 UTC | Casual-friendly, progressing raiders welcome! 🎮",
      owner_id: admin.id,
    },
  });

  console.log(`✓ Created community: ${community.name}`);

  // Add all users as members
  await Promise.all(
    [admin, ...users].map((user) =>
      prisma.communityMember.upsert({
        where: {
          community_id_user_id: {
            community_id: community.id,
            user_id: user.id,
          },
        },
        update: {},
        create: {
          community_id: community.id,
          user_id: user.id,
          role: user.id === admin.id ? "owner" : "member",
        },
      })
    )
  );

  // Define WoW guild channels structure
  interface ChannelDef {
    name: string;
    type: "text" | "voice";
    description: string;
    sortOrder: number;
  }

  const channelDefs: ChannelDef[] = [
    // Admin/Guild Info
    { name: "announcements", type: "text", description: "Guild announcements, maintenance alerts, and important updates. Read-only for members.", sortOrder: 0 },
    { name: "guild-rules", type: "text", description: "Guild charter, conduct rules, and expectations. Please read carefully.", sortOrder: 1 },
    { name: "roster", type: "text", description: "Guild member roster and recruitment information.", sortOrder: 2 },

    // Raiding
    { name: "raid-schedule", type: "text", description: "Raid schedule, dates, times, and signup links. Currently progressing Nerub-ar Palace!", sortOrder: 3 },
    { name: "raid-tactics", type: "text", description: "Boss tactics, strategy discussion, and raid notes. Share your tips and strats here!", sortOrder: 4 },
    { name: "raid-signups", type: "text", description: "Weekly raid signups and attendance confirmation.", sortOrder: 5 },
    { name: "loot-council", type: "text", description: "Loot council decisions, distribution notes, and item discussions.", sortOrder: 6 },

    // Social
    { name: "general", type: "text", description: "General discussion, off-topic chat, and member interactions.", sortOrder: 7 },
    { name: "introductions", type: "text", description: "New members introduce yourselves! Tell us about your main, playstyle, and how you found us.", sortOrder: 8 },
    { name: "media-showcase", type: "text", description: "Share screenshots, videos, artwork, and cosplay. Show off your best moments!", sortOrder: 9 },
    { name: "off-topic", type: "text", description: "Off-topic discussion: memes, real-life updates, gaming news, etc.", sortOrder: 10 },

    // Economy
    { name: "market-tips", type: "text", description: "Gold-making strategies, flipping tips, and market analysis.", sortOrder: 11 },
    { name: "crafting-services", type: "text", description: "Guild crafters offering their services. Post your specialties and rates.", sortOrder: 12 },
    { name: "trading", type: "text", description: "Buy/sell/trade items, mats, and services within the guild.", sortOrder: 13 },

    // Voice channels
    { name: "raid-voice", type: "voice", description: "Main raid voice channel. Required for raid participation.", sortOrder: 14 },
    { name: "general-vc", type: "voice", description: "Casual voice chat for dungeons, mythic+ runs, and hanging out.", sortOrder: 15 },
    { name: "afk-lounge", type: "voice", description: "AFK/parking channel for those not actively chatting.", sortOrder: 16 },
  ];

  // Create channels
  const channels = await Promise.all(
    channelDefs.map((def, idx) =>
      prisma.channel.upsert({
        where: { id: `wow-guild-ch-${String(idx).padStart(3, "0")}` },
        update: {},
        create: {
          id: `wow-guild-ch-${String(idx).padStart(3, "0")}`,
          community_id: community.id,
          name: def.name,
          type: def.type,
          description: def.description,
          sort_order: def.sortOrder,
          visible: true,
        },
      })
    )
  );

  console.log(`✓ Created ${channels.length} channels (${channels.filter((c) => c.type === "text").length} text, ${channels.filter((c) => c.type === "voice").length} voice)`);

  // Add sample messages to various channels
  const messagesByChannel: Record<string, string[]> = {
    announcements: [
      "📢 **Guild Announcement**: Nerub-ar Palace raid starts TODAY at 19:30 UTC! Make sure you have flasks, potions, and food prepared.",
      "⚠️ **Maintenance Alert**: Server maintenance scheduled for Thursday 09:00-11:00 UTC. We'll be offline during this time.",
      "🎉 **Milestone**: Congratulations to the guild on reaching 50 members! We've officially become a major force on this realm!",
    ],
    "guild-rules": [
      "**Guild Charter & Conduct Rules**\n\n1. **Be Respectful**: Treat all members with respect. No racism, sexism, or hateful language.\n2. **No Drama**: Resolve conflicts privately with officers.\n3. **Raid Commitment**: Raiders must attend 70% of scheduled raids.\n4. **GDKP & Loot**: We use loot council. Discuss concerns with officers, not in chat.\n5. **Guild Bank**: Don't ninja! Ask before taking items.\n\nViolations may result in warning, suspension, or removal.",
    ],
    "raid-schedule": [
      "**Weekly Raid Schedule - Nerub-ar Palace Progression**\n\n📅 **Wednesday**: 19:30 UTC - Normal/Heroic Progression\n📅 **Friday**: 19:30 UTC - Heroic Farm + Attempts\n📅 **Sunday**: 18:00 UTC - Mythic Progression (Signups Required)\n\n⏰ **Signups**: Open Monday 12:00 UTC until 4 hours before raid\n\nCurrent progression: 5/8 Mythic ✨",
      "This week's raid is LIVE! Join raid group in 10 minutes 🔊",
    ],
    "raid-tactics": [
      "**Broodtwister Ovy Tactics**\n\n🎯 **Mechanic Overview**:\n- Phase 1: Stack on main tank, spread on Spread marker\n- Phase 2: Move to safe zones (marked by waypoints)\n- Phase 3: DPS race, stay behind boss\n\n💡 **Tips from veterans**:\n- Use cooldowns for second spread phase\n- Rangers assign to stack vs spread groups early\n- Healers: spam heals during DPS phase\n\nLet's oneshot this week! GG everyone last raid! 💪",
      "Anyone else struggling with phase 2? I keep hitting the poison clouds. Any tips?",
      "Phase 2 is easier if you pre-position at the waypoints. Move when he starts casting the breath attack.",
    ],
    "introductions": [
      "Hey everyone! I'm **Thrallmaster**, a Fury Warrior main with 8/8 Heroic and 2/8 Mythic. I've been playing WoW since Cataclysm and always loved raiding. Excited to join Eternal Kingdom! 🗡️",
      "Welcome Thrallmaster! Always great to have skilled warriors join us. Looking forward to raiding with you!",
      "Hi guild! I'm **Lightbringer**, Holy Paladin, 466 item level. First serious guild but very motivated to learn and progress. Ask me anything! ✨",
    ],
    "media-showcase": [
      "Just got this epic screenshot of our guild at the entrance before last Friday's raid! Everyone looked amazing! 📸",
      "My character's transmog is finally complete! What do you think of the color scheme? Took me weeks to farm all these pieces.",
      "Short highlight reel from our mythic bosses last week: https://youtu.be/example Great teamwork everyone! 🎥",
    ],
    "general": [
      "Anyone doing M+ today? Looking for group for +10 key in Brackenhide",
      "I can help! What dungeons are available?",
      "How's everyone doing today? Just finished work, ready to chill with some guild peeps 😄",
      "New patch notes are out! Did everyone see the class changes?",
      "The priest buffs look nice. Might level my alt priest now!",
    ],
    "market-tips": [
      "💰 **Flipping Opportunity**: Vibrant Shard prices are down to 18g per. Buy the dip! (Usually sells at 25-30g) 📈",
      "Great tip! I just bought 500 of them. Thanks for the heads up!",
      "Any recommendations for steady gold farms? I'm about 50k from my flying mount ✈️",
    ],
    "trading": [
      "**[WTB]** Spark of Dreams - paying 25k | PST in-game",
      "**[WTS]** Rousing Fire x50 @ 80g each or 3500g bulk",
      "**[LFH]** Looking for enchanter to shard some items. Tip: 100g per item",
    ],
    "off-topic": [
      "Just finished Baldur's Gate 3. Absolutely mind-blowing game. Anyone else playing it?",
      "Have you guys tried the new Zelda game? I'm super hyped about it 🎮",
      "Sometimes you just gotta take a break from WoW and touch grass lol. Just got back from a hike! 🏔️",
      "What's everyone watching lately? I need show recommendations",
      "Finishing up Arcane season 1. SO GOOD. Need season 2 NOW.",
    ],
  };

  // Get channel IDs for mapping
  const channelMap: Record<string, string> = {};
  channels.forEach((ch) => {
    const match = channelDefs.find((d) => d.name === ch.name);
    if (match) {
      channelMap[match.name] = ch.id;
    }
  });

  // Add messages
  let messageId = 1000;
  for (const [channelName, messages] of Object.entries(messagesByChannel)) {
    const channelId = channelMap[channelName];
    if (!channelId) continue;

    for (const content of messages) {
      const author = users[messageId % users.length];
      await prisma.message.create({
        data: {
          id: `wow-guild-msg-${String(messageId).padStart(5, "0")}`,
          channel_id: channelId,
          author_id: author.id,
          content,
          content_encrypted: false,
          created_at: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000), // Random date in past 7 days
        },
      });
      messageId++;
    }
  }

  console.log(`✓ Created ${messageId - 1000} sample messages across channels`);
  console.log("\n🎮 **WoW Guild Demo Server Created Successfully!**\n");
  console.log("📋 **Guild**: Eternal Kingdom");
  console.log("👥 **Members**: " + (users.length + 1));
  console.log("💬 **Text Channels**: " + channels.filter((c) => c.type === "text").length);
  console.log("🔊 **Voice Channels**: " + channels.filter((c) => c.type === "voice").length);
  console.log("\n🌐 Open: http://localhost:5173");
  console.log(`🔑 Login: ${adminEmail} / ${adminPassword}`);
  console.log("\n💡 **Tip**: Try other accounts (thrallmaster@example.com, etc.) with password 'password123'");
  console.log("✅ Seed complete!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
