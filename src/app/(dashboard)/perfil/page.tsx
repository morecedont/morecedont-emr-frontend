import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import ProfileForm from "./components/ProfileForm"
import PhoneVerificationCard from "./components/PhoneVerificationCard"
import PasswordCard from "./components/PasswordCard"

export const metadata = {
  title: "Mi perfil — Morecedont",
}

export default async function ProfilePage() {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const user = await prisma.user.findUnique({
    where: { id: profile.id },
    select: { emailVerified: true },
  })

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-3xl font-bold font-headline text-on-surface truncate">
          Mi perfil
        </h1>
        <p className="text-sm text-secondary">
          Actualiza tus datos y la seguridad de tu cuenta.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <ProfileForm
            fullName={profile.full_name}
            email={profile.email}
            emailVerified={user?.emailVerified ?? false}
            phone={profile.phone ?? ""}
            phoneVerified={!!profile.phone_verified_at}
            licenseNumber={profile.license_number ?? ""}
            specialty={profile.specialty ?? ""}
          />
        </div>

        <aside className="space-y-6 min-w-0">
          <PhoneVerificationCard
            phone={profile.phone ?? ""}
            phoneVerified={!!profile.phone_verified_at}
          />
          <PasswordCard />
        </aside>
      </div>
    </div>
  )
}
