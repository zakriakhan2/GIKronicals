"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth";
import { slugify } from "@/lib/utils";
import { SOCIETY_CATEGORIES, type Role, type SocietyCategory } from "@/lib/constants";

export type AuthState = { error?: string } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !valid) return { error: "Email or password is incorrect." };

  await createSession(user.id, user.role as Role);
  redirect("/dashboard");
}

export async function registerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const role: Role = formData.get("role") === "SOCIETY" ? "SOCIETY" : "STUDENT";
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const categoryInput = text(formData, "category");

  if (name.length < 2) return { error: role === "SOCIETY" ? "Enter your society's name." : "Enter your full name." };
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Use a password with at least 8 characters." };

  if (await prisma.user.findUnique({ where: { email } })) {
    return { error: "An account with this email already exists. Sign in instead." };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  let userId: string;

  if (role === "SOCIETY") {
    const category = (SOCIETY_CATEGORIES as readonly string[]).includes(categoryInput)
      ? (categoryInput as SocietyCategory)
      : "ARTS_MEDIA_COMMUNITY";

    if (await prisma.society.findUnique({ where: { name } })) {
      return { error: "A society with this name is already registered." };
    }
    let slug = slugify(name) || "society";
    if (await prisma.society.findUnique({ where: { slug } })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;

    const user = await prisma.user.create({
      data: {
        email, name, passwordHash, role,
        society: {
          create: {
            name, shortName: name, slug, category,
            background: "This society has not added its background yet.",
          },
        },
      },
    });
    userId = user.id;
  } else {
    const user = await prisma.user.create({ data: { email, name, passwordHash, role } });
    userId = user.id;
  }

  await createSession(userId, role);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  destroySession();
  redirect("/login");
}
