/**
 * Email service.
 *
 * Interface: send(to, templateName, data, locale)
 * Drivers: log (default dev) | smtp | ses | mailgun
 * Templates: file-based in apps/server/email-templates/{locale}/
 *
 * Adding a new driver never requires modifying the interface.
 * Adding a new locale = adding a template file.
 */

import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import { env } from "../lib/env.js";
import { logger } from "../lib/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(__dirname, "..", "email-templates");

export type EmailTemplateName = "welcome" | "password-reset" | "invite" | "export-ready" | "email-verification" | "content-report";

interface EmailOptions {
  to: string; // PII — never logged
  templateName: EmailTemplateName;
  data: Record<string, string>;
  locale?: string;
}

async function loadTemplate(templateName: string, locale: string): Promise<string> {
  const localePath = join(TEMPLATES_DIR, locale, `${templateName}.html`);
  const fallbackPath = join(TEMPLATES_DIR, "en-GB", `${templateName}.html`);

  try {
    return await readFile(localePath, "utf-8");
  } catch {
    // Fall back to en-GB
    return await readFile(fallbackPath, "utf-8");
  }
}

function interpolate(template: string, data: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => data[key] ?? `{{${key}}}`);
}

function extractSubject(html: string): string {
  const match = html.match(/<title>(.*?)<\/title>/s);
  return match?.[1]?.trim() ?? "Constellia notification";
}

// ── Drivers ──────────────────────────────────────────────────────────────────

type Transport = {
  send: (to: string, subject: string, html: string) => Promise<void>;
};

function createLogTransport(): Transport {
  return {
    async send(_to, subject, html) {
      logger.info(
        { event: "email.log", subject, preview: html.slice(0, 200) },
        "[LOG DRIVER] Email would be sent",
      );
    },
  };
}

function createSmtpTransport(): Transport {
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? 587,
    secure: env.SMTP_SECURE ?? false,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });

  const from = env.SMTP_FROM ?? "noreply@constellia.app";

  return {
    async send(to, subject, html) {
      await transporter.sendMail({ from, to, subject, html });
    },
  };
}

// ── EmailService ──────────────────────────────────────────────────────────────

export class EmailService {
  private readonly transport: Transport;

  constructor() {
    switch (env.EMAIL_DRIVER) {
      case "smtp":
        this.transport = createSmtpTransport();
        break;
      case "ses":
      case "mailgun":
        // TODO: implement SES and Mailgun drivers in a later task
        logger.warn(
          { event: "email.driver.unsupported", driver: env.EMAIL_DRIVER },
          `Email driver '${env.EMAIL_DRIVER}' not yet implemented — falling back to log`,
        );
        this.transport = createLogTransport();
        break;
      default:
        this.transport = createLogTransport();
    }
  }

  async send(options: EmailOptions): Promise<void> {
    const { to, templateName, data, locale = "en-GB" } = options;

    try {
      const rawHtml = await loadTemplate(templateName, locale);
      const html = interpolate(rawHtml, {
        ...data,
        appUrl: env.APP_URL,
        communityLabel: env.APP_COMMUNITY_LABEL,
        privacyPolicyUrl: env.PRIVACY_POLICY_URL,
        year: String(new Date().getFullYear()),
      });
      const subject = extractSubject(html);

      await this.transport.send(to, subject, html);

      logger.info(
        { event: "email.sent", template: templateName, locale },
        "Email sent",
      );
    } catch (err) {
      logger.error(
        { event: "email.error", template: templateName, error: String(err) },
        "Failed to send email",
      );
      // Never throw — email failures should not break the request
    }
  }
}

export const emailService = new EmailService();
