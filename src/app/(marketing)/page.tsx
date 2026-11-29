import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { WhyDifferent } from "@/components/landing/WhyDifferent";
import { Personas } from "@/components/landing/Personas";
import { PrivacySection } from "@/components/landing/PrivacySection";
import { FAQ } from "@/components/landing/FAQ";
import { Footer } from "@/components/landing/Footer";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <WhyDifferent />
      <Personas />
      <PrivacySection />
      <FAQ />
      <Footer />
    </>
  );
}
