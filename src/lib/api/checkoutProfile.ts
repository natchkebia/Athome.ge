import { ApiError } from "./client";
import { getCurrentUser, updateProfile, type AuthUser } from "./auth";
import { authorizedRequest } from "./authorized";
export type ProfileUpdate = Partial<Pick<AuthUser, "firstName" | "lastName" | "phone" | "additionalPhone" | "personalNumber" | "citizenship" | "accountType" | "companyName" | "identificationCode" | "representativeName">>;
export async function getCheckoutProfile(): Promise<AuthUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  try { return { ...user, ...await authorizedRequest<Partial<AuthUser>>("/api/profile") }; }
  catch (error) {
    if (error instanceof ApiError && [404, 405].includes(error.status)) return user;
    throw error;
  }
}
export async function updateCheckoutProfile(payload: ProfileUpdate): Promise<AuthUser> {
  try { await authorizedRequest<unknown>("/api/profile", { method: "PUT", body: JSON.stringify(payload) }); }
  catch (error) {
    if (error instanceof ApiError && [404, 405].includes(error.status) && Object.keys(payload).every(key => ["firstName", "lastName", "phone"].includes(key))) {
      const user = await getCurrentUser();
      if (!user) throw new Error("Unauthorized");
      return updateProfile({ firstName: payload.firstName ?? user.firstName, lastName: payload.lastName ?? user.lastName, phone: payload.phone ?? user.phone });
    }
    throw error;
  }
  const user = await getCheckoutProfile();
  if (!user) throw new Error("Unauthorized");
  return user;
}
