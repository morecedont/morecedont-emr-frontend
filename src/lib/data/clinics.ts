import { unstable_cache } from "next/cache"
import { prisma } from "@/lib/prisma"

export const getDoctorClinics = unstable_cache(
  async (doctorId: string) => {
    // Las clínicas que registró el doctor: no se comparten con otros doctores.
    return prisma.clinics.findMany({
      where: { created_by: doctorId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    })
  },
  ["doctor-clinics"],
  { revalidate: 3600, tags: ["doctor-clinics"] }
)
