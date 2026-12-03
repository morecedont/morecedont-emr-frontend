import { getProfile, getSessionUserId } from "@/lib/session"
import Navbar from "./(home)/components/Navbar"
import HeroSection from "./(home)/components/HeroSection"
import ProblemSection from "./(home)/components/ProblemSection"
import WhatIsSection from "./(home)/components/WhatIsSection"
import BenefitsSection from "./(home)/components/BenefitsSection"
import HowItWorksSection from "./(home)/components/HowItWorksSection"
import ForWhomSection from "./(home)/components/ForWhomSection"
import FAQSection from "./(home)/components/FAQSection"
import CTASection from "./(home)/components/CTASection"
import Footer from "./(home)/components/Footer"
import LandingAnalytics from "./(home)/components/LandingAnalytics"

export default async function HomePage() {
  const userId = await getSessionUserId()

  type UserStatus = "active" | "pending" | "rejected"
  let userStatus: UserStatus | null = null

  if (userId) {
    const profile = await getProfile()
    userStatus = (profile?.status as UserStatus | undefined) ?? "active"
  }

  return (
    <>
      <Navbar isAuthenticated={!!userId} userStatus={userStatus} />
      <main>
        <HeroSection />
        <ProblemSection />
        <WhatIsSection />
        <BenefitsSection />
        <HowItWorksSection />
        <ForWhomSection />
        <FAQSection />
        <CTASection />
      </main>
      <Footer />
      <LandingAnalytics />
    </>
  )
}
